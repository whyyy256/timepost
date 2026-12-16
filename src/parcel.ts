import { Buffer } from 'buffer'
import { decodeArmor, encodeArmor } from 'tlock-js/age/armor.js'
import { chain, scheduled } from './drand'

export const maxFile = 65536
export const maxLink = 16384

// One canonical quicknet stanza (96-byte G2 point + two 16-byte components).
const header = /^age-encryption\.org\/v1\n-> tlock ([1-9]\d{0,9}) ([a-f0-9]{64})\n(?:[A-Za-z0-9+/]{64}\n){2}[A-Za-z0-9+/]{43}\n--- [A-Za-z0-9+/]{43}\n/

export function inspect(raw: string) {
  const match = header.exec(raw)
  if (!match || match[2] !== chain.hash || raw.length < match[0].length + 32 || raw.length > 40000)
    throw Error('Invalid AGE')
  const round = Number(match[1])
  return { raw, round, when: scheduled(round) }
}
export type Parcel = ReturnType<typeof inspect>

export function fromArmor(armor: string) {
  if (armor.length > maxFile) throw Error('Oversized file')
  const raw = decodeArmor(armor)
  if (encodeArmor(raw) !== armor) throw Error('Invalid armor')
  return inspect(raw)
}

function base64url(bytes: Buffer) {
  return bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// tp1 carries the actual AGE header, with no duplicate round or chain.
export function encode({ raw }: Parcel) {
  const size = Buffer.alloc(4)
  size.writeUInt32BE(raw.length)
  return 'tp1.' + base64url(Buffer.concat([size, Buffer.from(raw, 'binary')]))
}

export function decode(token: string) {
  if (token.length > maxFile || !/^tp1\.[A-Za-z0-9_-]+$/.test(token)) throw Error('Invalid token')
  const bytes = Buffer.from(token.slice(4), 'base64')
  if (bytes.length < 4 || bytes.readUInt32BE(0) !== bytes.length - 4 || base64url(bytes) !== token.slice(4))
    throw Error('Truncated token')
  return inspect(bytes.subarray(4).toString('binary'))
}

export function importText(input: string) {
  if (input.length > maxFile) throw Error('Oversized input')
  const text = input.trim()
  if (text.startsWith('-----BEGIN AGE')) return fromArmor(text.replace(/\r\n/g, '\n') + '\n')
  return decode(text.slice(text.indexOf('#') + 1))
}

export const armor = (parcel: Parcel) => encodeArmor(parcel.raw)
