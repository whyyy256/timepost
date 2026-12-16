import { beijing } from './time'
import { encode, maxLink, type Parcel } from './parcel'

export const publicURL = import.meta.env.VITE_PUBLIC_BASE_URL || 'https://whyyy256.github.io/timepost/'
const base = new URL(publicURL)
if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash ||
    !publicURL.endsWith('/')) throw Error('Invalid public base URL')

export function address(input: string) {
  const parts = input.split('@')
  const [local, domain] = parts
  if (parts.length !== 2 || input.length > 254 || local.length > 64
    || !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(local)
    || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain))
    throw Error('请填写一个有效的收件邮箱。')
  return encodeURIComponent(local) + '@' + domain
}

export function notification(to: string, p: Parcel, asFile = false) {
  const link = publicURL + '#' + encode(p)
  const fileOnly = link.length > maxLink
  const attachment = fileOnly || asFile
  const subject = '【时间邮局】你有一封时间来信'
  const body = [
    '有人寄给你一封时间来信。', '解锁时间（北京时间）' + beijing(p.when), '',
    ...(attachment
      ? ['请保存附件，到时间邮局选择「拆信」并导入文件。', publicURL]
      : ['到期后打开以下链接拆信，无需注册。', link, '', '若无法点击，请复制完整链接到浏览器。']),
  ].join('\r\n')
  const uri = 'mailto:' + address(to) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
  return { to, subject, body, uri, link, attachment, fileOnly, long: uri.length > 1800 }
}

export function inviteLink(email: string) {
  return publicURL + '#to=' + address(email)
}

export function inviteEmail(hash: string) {
  if (!hash.startsWith('#to=') || hash.length > 800) throw Error('Invalid invitation')
  const email = decodeURIComponent(hash.slice(4))
  address(email)
  return email
}
