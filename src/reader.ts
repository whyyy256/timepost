import { openWithBeacon } from './crypto'
import { importText, maxFile, type Parcel } from './parcel'
import { beaconURL, relays, BadBeacon, Pending, NetworkFailure } from './drand'
import { beijing } from './time'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const message = (text: string) => { el('result').textContent = text }
let current: Parcel | undefined
let revision = 0

async function load(source: string | File) {
  const request = ++revision
  current = undefined
  el('locked').hidden = el('letter').hidden = true
  for (const id of ['heading','text','signature']) el(id).textContent = ''
  el('saveBeacon').onclick = null
  input('beacon').value = input('beaconFile').value = ''
  message('')
  try {
    if (typeof source !== 'string' && source.size > maxFile) throw Error()
    const text = typeof source === 'string' ? source : await source.text()
    if (request !== revision) return
    const p = importText(text)
    current = p
    el('schedule').textContent = '预计解锁时间（北京）' + beijing(p.when) + ' · 第 ' + p.round + ' 轮'
    el('sources').replaceChildren(...relays.map(host => {
      const a = document.createElement('a')
      a.href = beaconURL(host, p.round)
      a.target = '_blank'
      a.rel = 'noreferrer'
      a.textContent = new URL(host).host + ' ↗'
      return a
    }))
    el('locked').hidden = false
  } catch {
    if (request === revision) message('无法读取，请检查信件文件或完整链接。')
  }
}

async function unlock(source?: string | File) {
  const p = current
  if (!p) return
  const request = ++revision
  message('正在验证信标…')
  try {
    let manual: unknown
    if (source !== undefined) {
      if ((typeof source === 'string' ? source.length : source.size) > 4096) throw new BadBeacon()
      try { manual = JSON.parse(typeof source === 'string' ? source : await source.text()) }
      catch { throw new BadBeacon() }
    }
    const { letter, beacon } = await openWithBeacon(p, manual)
    if (revision !== request) return
    el('heading').textContent = letter.title
    el('text').textContent = letter.body
    el('signature').textContent = letter.sender
    el('locked').hidden = true
    el('letter').hidden = false
    message('信标验证通过，已在本机拆信。')
    el('saveBeacon').onclick = () => {
      const a = document.createElement('a')
      a.download = 'beacon.json'
      a.href = URL.createObjectURL(new Blob([JSON.stringify(beacon)], {type:'application/json'}))
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    }
  } catch (error) {
    if (revision !== request) return
    if (error instanceof Pending) message('尚未获取到该轮信标，请到期后再试。')
    else if (error instanceof NetworkFailure) message('网络连接失败，可手动导入信标。')
    else if (error instanceof BadBeacon) message('信标格式、轮次或签名验证失败。')
    else message('信件解密失败，请检查文件是否完整。')
  }
}

input('letterFile').onchange = () => {
  const file = input('letterFile').files?.[0]
  if (file) void load(file)
}
input('beaconFile').onchange = () => {
  const file = input('beaconFile').files?.[0]
  input('beaconFile').value = ''
  if (file) void unlock(file)
}
el('load').onclick = () => load(input('token').value)
el('online').onclick = () => unlock()
el('manual').onclick = () => unlock(input('beacon').value)
