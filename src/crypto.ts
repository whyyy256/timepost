import { Buffer, timelockEncrypt } from 'tlock-js'
import { decryptAge } from 'tlock-js/age/age-encrypt-decrypt.js'
import { decryptOnG2 } from 'tlock-js/crypto/ibe.js'
import { chain, fetchVerified, offline, roundFor, verified } from './drand'
import { fromArmor, inspect, type Parcel } from './parcel'

export type Letter = { v: 1, title: string, sender: string, body: string, unlockAt: string }
export const byteLength = (s: string) => new TextEncoder().encode(s).length

function validate(letter: Letter) {
  const { title, sender, body, unlockAt } = letter
  if (letter.v !== 1 || typeof title !== 'string' || typeof sender !== 'string'
    || typeof body !== 'string' || !body.trim() || typeof unlockAt !== 'string'
    || new Date(unlockAt).toISOString() !== unlockAt) throw Error('请检查信件内容和时间。')
  if ([...title].length > 100 || [...sender].length > 100) throw Error('标题和署名各限 100 个字符。')
  if (byteLength(body) > 4096) throw Error('正文超出 4096 字节，请缩短信件。')
  return roundFor(Date.parse(unlockAt))
}

export async function seal(letter: Letter) {
  const round = validate(letter)
  const ct = await timelockEncrypt(round, Buffer.from(JSON.stringify(letter), 'utf8'), offline)
  const parcel = fromArmor(ct)
  if (parcel.round !== round) throw Error('Round mismatch')
  return parcel
}

export async function openLetter(parcel: Parcel, manual?: unknown): Promise<Letter> {
  return (await openWithBeacon(parcel, manual)).letter
}

export async function openWithBeacon(parcel: Parcel, manual?: unknown) {
  const { raw, round } = inspect(parcel.raw)
  if (round !== parcel.round) throw Error('Round mismatch')
  const beacon = manual === undefined ? await fetchVerified(round) : await verified(manual, round)

  // tlock-js 0.9's high-level decryptor rejects a slow local clock before fetching.
  // Use its same AGE and IBE primitives after verifying the exact BLS signature.
  const data = await decryptAge(raw, async recipients => {
    const [{ type, args, body }] = recipients
    if (recipients.length !== 1 || type !== 'tlock' || args.length !== 2 ||
        args[0] !== String(round) || args[1] !== chain.hash || body.length !== 128) throw Error('Invalid stanza')
    return decryptOnG2(Buffer.from(beacon.signature, 'hex'), {
      U: body.subarray(0, 96), V: body.subarray(96, 112), W: body.subarray(112),
    })
  })
  const letter: Letter = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data))
  if (validate(letter) !== round) throw Error('Invalid schedule')
  return { letter, beacon }
}
