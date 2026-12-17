import { afterEach, describe, expect, test, vi } from 'vitest'
import { defaultChainInfo, roundAt, timelockDecrypt, timelockEncrypt } from 'tlock-js'
import { setTimeout as wait } from 'node:timers/promises'
import { seal, openLetter, type Letter } from '../src/crypto'
import { address, notification, publicURL, inviteLink, inviteEmail } from '../src/email'
import { chain, scheduled, roundFor, verified, offline, fetchVerified,
  Pending, NetworkFailure, BadBeacon, relays, beaconURL } from '../src/drand'
import { decode, encode, importText, armor, inspect, fromArmor } from '../src/parcel'
import { countdown, beijing, requested, presetTime } from '../src/time'
import beacon from './beacon.json'
import example from './vector.json'

const {round} = beacon
const letter: Letter = { ...example.payload, v:1 }
const p = decode(example.token)
const to = 'test+abc@example.org'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Beijing time and pinned quicknet', () => {
  test('matches the official mainnet and aligns upwards', () => {
    expect(chain).toEqual(defaultChainInfo)
    expect(scheduled(1)).toBe(chain.genesis_time * 1000)
    const t = scheduled(round)
    expect(roundAt(t, chain)).toBe(round)
    expect(roundAt(t+1, chain)).toBe(round)
    expect(roundFor(t-1)).toBe(round)
    expect(roundFor(t)).toBe(round)
    expect(roundFor(t+1)).toBe(round+1)
    expect(() => scheduled(3.5)).toThrow()
    expect(() => scheduled(0)).toThrow()
  })
  test('normalizes New Year and leap day regardless of machine timezone', () => {
    const ms = requested('2027-01-01','00:00', 0)
    expect(new Date(ms).toISOString()).toBe('2026-12-31T16:00:00.000Z')
    expect(beijing(requested('2028-02-29','19:30',0))).toBe('2028-02-29 19:30:00')
    expect(() => requested('2400-01-01','12:00',0)).toThrow()
    expect(() => requested('2027-01-01','24:00',0)).toThrow()
    expect(() => requested('2027-01-01','08:60',0)).toThrow()
    expect(countdown(86400001)).toBe('1 天 00:00:01')
    expect(() => requested('2027-02-29','00:00',0)).toThrow()
    expect(() => requested('2027-01-01','00:00',ms-14999)).toThrow()
    expect(() => requested('2027-01-01','00:00',ms+1000)).toThrow()
  })
})

describe('actual BLS and tlock AGE', () => {
  test('published vector, Unicode, blank lines, armor, local clock behind', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(0)
    expect(encode(p)).toBe(example.token)
    expect(importText(armor(p).replaceAll('\n','\r\n'))).toEqual(p)
    expect(importText(publicURL+'#'+example.token)).toEqual(p)
    expect(await openLetter(p, beacon)).toEqual(letter)
  })
  test('randomized offline encryption interoperates with official decryptor', async () => {
    const network = vi.fn()
    vi.stubGlobal('fetch',network)
    const a = await seal(letter)
    const b = await seal(letter)
    expect(encode(a)).not.toBe(encode(b))
    expect(await openLetter(decode(encode(a)),beacon)).toEqual(letter)
    const bytes = await timelockDecrypt(armor(b), {...offline, get: async () => beacon})
    expect(JSON.parse(bytes.toString())).toEqual(letter)
    expect(network).not.toHaveBeenCalled()
  })
  test('fake future date and relabeled historical BLS signature cannot open a future letter', async () => {
    const future = await seal({...letter, unlockAt:'2200-01-01T00:00:00.000Z'})
    vi.spyOn(Date, 'now').mockReturnValue(future.when+1)
    await expect(openLetter(future, beacon)).rejects.toThrow(BadBeacon)
    await expect(openLetter(future, {...beacon, round:future.round})).rejects.toThrow(BadBeacon)
    await expect(verified({...beacon,signature:'00'.repeat(48)},round)).rejects.toThrow(BadBeacon)
    await expect(verified({...beacon, randomness:'aa'.repeat(32)},round)).rejects.toThrow(BadBeacon)
  })
  test('rejects altered ciphertext, chain, round, stanza and authenticated date mismatch',async () => {
    expect(() => inspect(p.raw.replace(chain.hash, '0'.repeat(64)))).toThrow()
    expect(() => inspect(p.raw.replace('-> tlock','-> scrypt'))).toThrow()
    await expect(openLetter({...p,round:round-1},beacon)).rejects.toThrow()
    const altered = p.raw.slice(0,-1)+String.fromCharCode(p.raw.charCodeAt(p.raw.length-1)^1)
    await expect(openLetter(inspect(altered), beacon)).rejects.toThrow()
    const bad = await timelockEncrypt(round, Buffer.from(JSON.stringify({...letter,unlockAt:'2028-01-01T00:00:00.000Z'})), offline)
    await expect(openLetter(fromArmor(bad),beacon)).rejects.toThrow('Invalid schedule')
  })
  test('strict token and input limits',async () => {
    for (const bad of ['tp2.'+example.token.slice(4),example.token.slice(0,-1),example.token+'=',
      'tp1.'+'A'.repeat(65536),'tp1.***','tp1.A']) expect(() => decode(bad)).toThrow()
    await expect(seal({...letter, title:'📬'.repeat(101)})).rejects.toThrow()
    await expect(seal({...letter, body:'中'.repeat(1366)})).rejects.toThrow()
    await expect(seal({...letter, body:'   '})).rejects.toThrow()
  })
})

describe('relay validation and failover', () => {
  test('a forged first reply, CORS rejection and 429 do not block a valid reply',async () => {
    const mock = vi.fn(async (url:string, init:RequestInit) => {
      const host = new URL(url).origin
      expect(url).toBe(beaconURL(host,round))
      expect(init).toMatchObject({referrerPolicy:'no-referrer', credentials:'omit',redirect:'error'})
      if (host === relays[0]) return Response.json({...beacon,round:round+1})
      if (host === relays[1]) throw TypeError('CORS')
      if (host === relays[2]) return new Response('',{status:429})
      await wait(5)
      return Response.json(beacon)
    })
    vi.stubGlobal('fetch',mock)
    expect(await openLetter(p)).toEqual(letter)
    expect(mock).toHaveBeenCalledTimes(4)
    expect(mock.mock.calls.every(([,init]) => init.signal?.aborted)).toBe(true)
  })
  test('timeouts abort and failure is recoverable',async () => {
    vi.stubGlobal('fetch', (_:string, init:RequestInit) => new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(Error('aborted')))
    }))
    await expect(fetchVerified(round,10)).rejects.toThrow(NetworkFailure)
    vi.stubGlobal('fetch', async () => Response.json(beacon))
    expect(await fetchVerified(round)).toEqual(beacon)
  })
  test.each([404,425,429,503])('classifies HTTP %s',async status => {
    vi.stubGlobal('fetch',async()=>new Response('',{status}))
    await expect(fetchVerified(round)).rejects.toThrow([404,425].includes(status)?Pending:NetworkFailure)
  })
  test('no usable signature', async () => {
    vi.stubGlobal('fetch',async()=>Response.json({...beacon,round:1}))
    await expect(fetchVerified(round)).rejects.toThrow(BadBeacon)
  })
})

describe('ordinary mail', () => {
  test('preserves one address, CRLF, hash, privacy, no truncation', () => {
    const draft = notification(to,p)
    const uri = new URL(draft.uri)
    expect(uri.pathname).toBe('test%2Babc@example.org')
    expect(uri.hash).toBe('')
    expect(uri.searchParams.get('body')).toBe(draft.body)
    expect(uri.searchParams.get('subject')).toBe(draft.subject)
    expect(draft.body).toContain('\r\n'+publicURL+'#'+example.token+'\r\n')
    for(const field of [letter.sender,letter.title,letter.body,to]) expect(draft.body+draft.subject+draft.link).not.toContain(field)
    expect(draft.long).toBe(false)
  })
  test('blocks header injection and multiple addresses', () => {
    for(const bad of ['a@example.com\r\nBcc:x@y.net','a@b.co,c@d.co','a@b.co;c@d.co',
      'a@b.co?subject=x','a%0a@b.co','a@b','@b.co','a..b@b.co','a@-b.co'])
      expect(() => address(bad)).toThrow()
  })
  test('long emails and an oversized URL use distinct fallback paths',async () => {
    const long = notification(to,await seal({...letter,body:'📬'.repeat(1024)}))
    expect(long.long).toBe(true)
    expect(long.body).toContain(long.link)
    const p = await seal({...letter,body:'a'+'\u0001'.repeat(4095)})
    const file = notification(to,p)
    expect(file.fileOnly).toBe(true)
    expect(file.body).not.toContain('#tp1.')
    expect(await openLetter(importText(encode(p)),beacon)).toMatchObject({body:'a'+'\u0001'.repeat(4095)})
  })
})

describe('calendar shortcuts in Beijing time', () => {
  test('year rollover, lead time and leap-day clamping', () => {
    const leap = Date.parse('2028-02-28T16:31:42Z')
    expect(presetTime('year', leap)).toBe('2029-02-28 00:31')
    expect(presetTime('year', Date.parse('2027-02-28T07:00:00Z'))).toBe('2028-02-28 15:00')
    expect(presetTime('newYear', Date.parse('2026-12-31T15:59:45Z'))).toBe('2027-01-01 00:00')
    expect(presetTime('newYear', Date.parse('2026-12-31T15:59:46Z'))).toBe('2028-01-01 00:00')
    expect(presetTime('newYear', Date.parse('2026-12-31T16:00:00Z'))).toBe('2028-01-01 00:00')
  })
})

describe('postcard invitations', () => {
  test('only encodes the validated address in a URL fragment, including literal plus signs', () => {
    const url = new URL(inviteLink(to))
    expect(url.hash).toBe('#to=test%2Babc@example.org')
    expect(inviteEmail(url.hash)).toBe(to)
    expect(inviteEmail('#to=test+abc%40example.org')).toBe(to)
    url.hash = ''
    expect(url.href).toBe(publicURL)
  })

  test('handles long addresses and rejects malformed or ambiguous recipients', () => {
    const long = '+'.repeat(64) + '@' + ('a'.repeat(63) + '.').repeat(2) + 'example.org'
    expect(inviteEmail(new URL(inviteLink(long)).hash)).toBe(long)
    for (const value of ['a@b', '', 'a@example.com&bcc=b@example.org', 'a@example.org%0aBCC:x',
      'a@example.org,b@example.org', '%ZZ', 'a'.repeat(65) + '@example.org', 'abc@evil.org?body=1']) {
      expect(() => inviteEmail('#to=' + value)).toThrow()
      expect(() => inviteLink(value)).toThrow()
    }
    expect(() => inviteEmail('#tp1.' + to)).toThrow()
  })
})
