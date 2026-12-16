import { roundTime, type ChainClient, type ChainInfo, type RandomnessBeacon } from 'drand-client'
import { verifyBeacon } from 'drand-client/beacon-verification.js'

export const chain: ChainInfo = Object.freeze({
  hash: '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971',
  public_key: '83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a',
  genesis_time: 1692803367,
  period: 3,
  groupHash: 'f477d5c89f21a17c863a7f937c6a6d15859414d2be09cd448d4279af331c5d3e',
  schemeID: 'bls-unchained-g1-rfc9380',
  metadata: { beaconID: 'quicknet' },
})
export const relays = [
  'https://api.drand.sh', 'https://api2.drand.sh',
  'https://api3.drand.sh', 'https://drand.cloudflare.com',
]
export const beaconURL = (host: string, round: number | 'latest') =>
  `${host}/${chain.hash}/public/${round}`

async function unavailable(): Promise<never> { throw Error('Offline encryption only') }
export const offline: ChainClient = {
  chain: () => ({ info: async () => chain, baseUrl: relays[0] + '/' + chain.hash }),
  options: {
    disableBeaconVerification: false, noCache: true,
    chainVerificationParams: { chainHash: chain.hash, publicKey: chain.public_key },
  },
  get: unavailable, latest: unavailable,
}

export function scheduled(round: number) {
  if (!Number.isSafeInteger(round) || round < 1 || round > 0xffffffff) throw Error('Invalid round')
  return roundTime(chain, round)
}

export function roundFor(ms: number) {
  const round = Math.ceil((ms - chain.genesis_time * 1000) / (chain.period * 1000)) + 1
  scheduled(round)
  return round
}

export class Pending extends Error {}
export class NetworkFailure extends Error {}
export class BadBeacon extends Error {}

export async function verified(input: unknown, target: number): Promise<RandomnessBeacon> {
  scheduled(target)
  try {
    const { round, signature, randomness } = input as RandomnessBeacon
    if (round !== target || typeof signature !== 'string' || !/^[0-9a-f]{96}$/.test(signature)
      || typeof randomness !== 'string' || !/^[0-9a-f]{64}$/.test(randomness)) throw Error()
    const beacon = { round, signature, randomness }
    if (await verifyBeacon(chain, beacon, target)) return beacon
  } catch { /* invalid JSON shape or invalid curve point */ }
  throw new BadBeacon()
}

export async function fetchVerified(round: number, timeout = 7000) {
  scheduled(round)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  let pending = false
  let invalid = false
  const attempts = relays.map(async host => {
    const response = await fetch(beaconURL(host, round), {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', redirect: 'error',
    })
    if (response.status === 404 || response.status === 425) pending = true
    if (!response.ok) throw new NetworkFailure()
    try {
      const raw = await response.text()
      if (raw.length > 4096) throw new BadBeacon()
      return await verified(JSON.parse(raw), round)
    } catch (error) {
      if (!controller.signal.aborted) invalid = true
      throw error
    }
  })
  try {
    return await Promise.any(attempts)
  } catch {
    if (invalid) throw new BadBeacon()
    if (pending) throw new Pending()
    throw new NetworkFailure()
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}
