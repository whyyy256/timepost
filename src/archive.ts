import { strToU8, zipSync } from 'fflate'
import type { RandomnessBeacon } from 'drand-client'
import readerBase64 from './generated/reader.txt?raw'
import { armor, encode, type Parcel } from './parcel'
import { chain, beaconURL, relays } from './drand'
import { beijing } from './time'

const name = 'TimePost-Reader.html'
const reader = () => Uint8Array.from(atob(readerBase64), c => c.charCodeAt(0))

function download(bytes: Uint8Array, filename: string, type: string) {
  const a = document.createElement('a')
  a.download = filename
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type}))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

export function downloadReader() {
  download(reader(), name, 'text/html;charset=utf-8')
}

export function downloadArchive(p: Parcel, beacon?: RandomnessBeacon) {
  const guide = [
    'TimePost 时间邮局 · 长期备份',
    '计划解锁（北京时间）' + beijing(p.when),
    '协议 tp1 / AGE v1 / drand quicknet',
    '轮次 ' + p.round, '链哈希 ' + chain.hash, '',
    '1. 将 ZIP 解压到一个文件夹。建议在两处保留副本。',
    '2. 用现代浏览器打开可信的 TimePost-Reader.html，选择 letter.timepost 或 letter.age。',
    beacon ? '3. 选择同一目录中的 beacon.json，即可断网验签、拆信。'
      : '3. 此包不含信标。到期后点击联网拆信，或从以下任一地址获取该轮信标 JSON 并导入。成功后请将信标保存到同一目录。',
    '已保存的工具不需要访问原网站。若目标信标一直未发布或无法取得，无法解密。',
    '到期后持有密文的人均可阅读。请勿公开分享此包或随意打开陌生人提供的 HTML。',
    '可从 https://github.com/whyyy256/timepost/releases 获取独立工具和 SHA-256 校验值。', '',
    ...relays.map(host => beaconURL(host, p.round)),
  ].join('\r\n')
  const files: Record<string, Uint8Array> = {
    [name]: reader(),
    'letter.timepost': strToU8(encode(p)),
    'letter.age': strToU8(armor(p)),
    'README.txt': strToU8('\uFEFF' + guide),
  }
  if (beacon) files['beacon.json'] = strToU8(JSON.stringify(beacon))
  download(zipSync(files, {level: 3}), 'TimePost-' + p.round + '.zip', 'application/zip')
}
