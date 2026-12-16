import { test, expect } from 'vitest'
import { setTimeout as wait } from 'node:timers/promises'
import { seal, openLetter } from '../src/crypto'
import { decode, encode } from '../src/parcel'
import { Pending, relays, beaconURL, verified } from '../src/drand'

test('real quicknet round before and after publication', async () => {
  const letter = { v: 1 as const, title: '测试', sender: '', body: '等到未来 🌱',
    unlockAt: new Date(Date.now() + 16000).toISOString() }
  const p = decode(encode(await seal(letter)))
  console.info('round', p.round, 'target', new Date(p.when).toISOString())
  await expect(openLetter(p)).rejects.toBeInstanceOf(Pending)
  expect(Date.now()).toBeLessThan(p.when)
  await wait(p.when - Date.now() + 2500)
  await expect(openLetter(p)).resolves.toEqual(letter)
}, 45000)

test('independent public relay probes', async () => {
  const results = await Promise.all(relays.map(async host => {
    try {
      const start = Date.now()
      const get = async (round: number | 'latest') => {
        const res = await fetch(beaconURL(host, round), { signal: AbortSignal.timeout(8000) })
        if (!res.ok) throw Error(String(res.status))
        return res.json()
      }
      const latest = await get('latest')
      await verified(latest, latest.round)
      await verified(await get(latest.round), latest.round)
      console.info(host, latest.round, Date.now() - start, 'ms')
      return true
    } catch (error) {
      console.warn(host, String(error))
      return false
    }
  }))
  expect(results.some(Boolean)).toBe(true)
}, 25000)
