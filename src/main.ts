import { localDraft } from './draft'
import { downloadArchive, downloadReader } from './archive'
import type { RandomnessBeacon } from 'drand-client'
import { seal, openWithBeacon, byteLength } from './crypto'
import { BadBeacon, NetworkFailure, Pending, beaconURL, relays } from './drand'
import { decode, encode, armor, importText, maxLink, maxFile, type Parcel } from './parcel'
import { address, notification } from './email'
import { beijing, countdown, presetTime, requested } from './time'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const field = (id: string) => el<HTMLInputElement | HTMLTextAreaElement>(id)
const put = (id: string, value: string) => { el(id).textContent = value }
const click = (id: string, handler: () => void) => { el(id).onclick = handler }
const button = (id: string) => el<HTMLButtonElement>(id)
const draft = el<HTMLFormElement>('draft')
const savedDraft = localDraft(draft, count, clearForm)
const panels = ['compose', 'ready', 'importer', 'waiting', 'opened']
let revision = 0
let timer: number | undefined
let retry: number | undefined
let draftReady = false

el('portable').hidden = location.protocol === 'file:'
for (const a of document.querySelectorAll<HTMLAnchorElement>('.readerLink')) {
  a.onclick = event => { event.preventDefault(); downloadReader() }
}
for (const id of ['helpBtn', 'privacy']) click(id, () => el<HTMLDialogElement>('guideDialog').showModal())

function show(panel: string) {
  revision++
  clearInterval(timer)
  clearTimeout(retry)
  for (const id of panels) el(id).hidden = id !== panel
  el('archive').hidden = true
  button('saveArchive').onclick = null
  const writing = ['compose', 'ready'].includes(panel)
  if (panel === 'compose') savedDraft.restore()
  if (writing) {
    const anchor = panel === 'compose' ? draft : el('instructions')
    anchor.before(el('draftTools'))
  }
  el('write').setAttribute('aria-pressed', String(writing))
  el('read').setAttribute('aria-pressed', String(!writing))
  if (panel !== 'opened') {
    for (const id of ['heading', 'text', 'signature', 'copied']) put(id, '')
    button('copyText').onclick = null
  }
  el('fallback').hidden = true
  field('selection').value = ''
  window.scrollTo(0, 0)
}

function navigate(panel: string) {
  if (location.hash) history.replaceState(null, '', location.href.split('#')[0])
  show(panel)
}
click('write', () => navigate(draftReady ? 'ready' : 'compose'))
click('again', () => { draftReady = false; navigate('compose') })
click('read', () => { put('importError', ''); navigate('importer') })
click('edit', () => { draftReady = false; show('compose') })

function count() {
  const text = field('body').value
  const bytes = byteLength(text)
  put('count', `${[...text].length} 字 · ${bytes} / 4096 字节`)
  el('count').classList.toggle('over', bytes > 4096)
}

function reset() {
  draftReady = false
  field('date').defaultValue = presetTime('newYear').slice(0, 10)
  field('time').defaultValue = '00:00'
  draft.reset()
  put('composeError', '')
  count()
}
function applyTime(value: string) {
  field('date').value = value.slice(0, 10)
  field('time').value = value.slice(11)
  put('composeError', '')
  field('time').dispatchEvent(new Event('input', { bubbles: true }))
}
for (const kind of ['newYear', 'year', 'fiveYears'] as const) {
  click(kind, () => applyTime(presetTime(kind)))
}

const birthdayDialog = el<HTMLDialogElement>('birthdayDialog')
const month = el<HTMLSelectElement>('month')
const day = el<HTMLSelectElement>('day')
function options(select: HTMLSelectElement, n: number, unit: string) {
  const previous = Number(select.value) || 1
  select.replaceChildren()
  for (let i = 1; i <= n; i++) select.add(new Option(i + unit, String(i).padStart(2,'0')))
  select.selectedIndex = Math.min(previous, n) - 1
}
options(month, 12, ' 月')
function updateDays() {
  options(day, new Date(Date.UTC(2000, Number(month.value), 0)).getUTCDate(), ' 日')
}
month.onchange = updateDays
updateDays()
click('birthday', () => birthdayDialog.showModal())
click('cancelBirthday', () => birthdayDialog.close())
el<HTMLFormElement>('birthdayForm').onsubmit = event => {
  event.preventDefault()
  applyTime(presetTime('birthday', Date.now(), month.value + '-' + day.value))
  birthdayDialog.close()
}

field('body').oninput = count
function clearForm() {
  reset()
  field('message').value = ''
  put('recipient', '')
  el('mailto').removeAttribute('href')
  for (const id of ['mailto', 'attach', 'copyTo', 'copyBody', 'copySubject', 'copyLink', 'previewLetter', 'save', 'age']) {
    el(id).onclick = null
  }
  if (!el('ready').hidden || !el('compose').hidden) show('compose')
}
click('clearDraft', savedDraft.discard)
click('new', savedDraft.discard)

draft.onsubmit = async event => {
  event.preventDefault()
  if (button('seal').disabled) return
  const current = revision
  const to = field('to').value
  put('composeError', '')
  try {
    address(to)
    const ms = requested(field('date').value, field('time').value)
    if (!field('body').value.trim()) throw Error('请先写下正文。')
    button('seal').disabled = true
    const letter = {
      v: 1 as const, title: field('title').value.trim() || '一封来自过去的信',
      sender: field('sender').value.trim(), body: field('body').value, unlockAt: new Date(ms).toISOString(),
    }
    const p = await seal(letter)
    if (revision === current) prepare(p, to)
  } catch (error) {
    const message = error instanceof Error && /^(请|标题|正文)/.test(error.message)
      ? error.message : '本地加密失败。请在新版浏览器中重试，草稿仍在。'
    put('composeError', message)
  } finally { button('seal').disabled = false }
}

function download(p: Parcel, age = false) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([age ? armor(p) : encode(p)], { type: 'application/octet-stream' }))
  a.download = 'TimePost-' + p.round + (age ? '.age' : '.timepost')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

async function copy(text: string, status = 'feedback') {
  const current = revision
  el('fallback').hidden = true
  try {
    await navigator.clipboard.writeText(text)
    if (revision === current) put(status, '已复制。')
  } catch {
    if (revision !== current) return
    put(status, '请长按或使用快捷键手动复制。')
    el(status).after(el('fallback'))
    el('fallback').hidden = false
    const box = field('selection')
    box.value = text
    box.focus()
    box.select()
    box.setSelectionRange(0, text.length)
  }
}

function offerArchive(p: Parcel, beacon?: RandomnessBeacon) {
  el('archive').hidden = false
  put('archiveError', '')
  put('archiveNote', beacon
    ? '含密文、拆信工具和已验证信标，可断网拆信。'
    : '含密文和拆信工具。到期后仍需取得公开信标。')
  click('saveArchive', () => {
    try { downloadArchive(p, beacon) }
    catch { put('archiveError', '备份生成失败，请单独保存密文和拆信工具。') }
  })
}

function prepare(p: Parcel, to: string, attachment = false) {
  const m = notification(to, p, attachment)
  draftReady = true
  show('ready')
  offerArchive(p)
  put('recipient', m.to)
  put('subject', m.subject)
  field('message').value = m.body
  put('feedback', '')
  const send = el<HTMLAnchorElement>('mailto')
  send.href = m.uri
  send.onclick = () => put('feedback', '已请求打开邮箱。若未跳转，请复制下方地址、主题与正文。')
  const info = m.attachment
    ? (m.fileOnly ? '链接超出限制。' : '') + '请先下载 .timepost 文件，再在邮箱中手动添加附件并发送。'
    : m.long ? '邮件较长，客户端可能截断链接。建议复制全文或改用附件，再在邮箱中确认发送。'
      : '请在自己的邮箱中核对收件地址和链接，点击发送。对方能看到你的发件地址。'
  put('instructions', info)
  send.className = m.long ? 'secondary' : 'primary'
  button('copyBody').className = m.long ? 'primary' : 'secondary'
  el('attach').hidden = m.fileOnly
  el('copyLink').hidden = m.fileOnly
  put('attach', m.attachment ? '改用链接' : '改用附件')
  click('attach', () => prepare(p, to, !m.attachment))
  click('copyTo', () => copy(to))
  click('copyBody', () => copy(m.body))
  click('copySubject', () => copy(m.subject))
  click('copyLink', () => copy(m.link))
  click('previewLetter', () => read(p))
  click('save', () => download(p))
  click('age', () => download(p, true))
}

function read(p: Parcel) {
  show('waiting')
  offerArchive(p)
  const current = revision
  const hosts = el('hosts')
  hosts.replaceChildren()
  for (const host of relays) {
    const a = document.createElement('a')
    a.href = beaconURL(host, p.round)
    a.target = '_blank'
    a.rel = 'noreferrer'
    a.textContent = new URL(host).hostname + ' ↗'
    hosts.append(a)
  }
  field('beacon').value = ''
  put('scheduled', beijing(p.when))
  put('status', '信件已加密。若设备时间不准，也可以手动尝试拆信。')
  put('open', '提前检查信标')
  click('backup', () => download(p))
  let busy = false
  let due = false
  let retries = 0
  async function attempt(manual = false) {
    if (busy || current !== revision) return
    clearTimeout(retry)
    busy = true
    button('verify').disabled = button('open').disabled = true
    put('status', manual ? '正在验证公开信标…' : '正在获取并验证公开信标…')
    try {
      let beacon: unknown
      if (manual) {
        const raw = field('beacon').value
        if (raw.length > 4096) throw new BadBeacon()
        try { beacon = JSON.parse(raw) } catch { throw new BadBeacon() }
      }
      const result = await openWithBeacon(p, beacon)
      const { letter } = result
      if (current !== revision) return
      show('opened')
      offerArchive(p, result.beacon)
      put('heading', letter.title)
      put('text', letter.body)
      put('signature', letter.sender)
      click('copyText', () => copy(letter.body, 'copied'))
    } catch (error) {
      if (current !== revision) return
      if (error instanceof Pending) {
        put('status', '尚未获取到目标轮次的信标。请在解锁时间后稍等片刻再试。')
        if (!manual && due && retries < 2) retry = window.setTimeout(() => attempt(), 2500 * ++retries)
      } else if (error instanceof NetworkFailure) {
        put('status', '信标服务连接失败。请更换网络后重试，或手动导入信标。')
      } else if (error instanceof BadBeacon) {
        put('status', '信标格式、轮次或签名验证失败，请检查来源并重试。')
      } else put('status', '无法解密。信件可能已损坏，请检查完整链接或尝试附件。')
      put('open', '重新尝试拆信')
    } finally {
      busy = false
      if (current === revision) button('verify').disabled = button('open').disabled = false
    }
  }
  button('verify').disabled = button('open').disabled = false
  click('open', () => attempt())
  click('verify', () => attempt(true))
  function tick() {
    const left = p.when - Date.now()
    if (left > 0) return put('remaining', countdown(left))
    if (busy) return
    due = true
    clearInterval(timer)
    put('remaining', '已到计划解锁时间')
    put('open', '拆开信件')
    void attempt()
  }
  timer = window.setInterval(tick, 1000)
  tick()
}

function invalid() {
  show('importer')
  put('importError', '无法识别信件。请检查链接是否完整，或导入有效的加密附件。')
}
click('load', () => {
  try { read(importText(field('token').value)) } catch { invalid() }
})
el<HTMLInputElement>('file').onchange = async () => {
  const input = el<HTMLInputElement>('file')
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const current = revision
  try {
    if (file.size > maxFile) throw Error()
    const text = await file.text()
    if (current === revision) read(importText(text))
  } catch { if (current === revision) invalid() }
}
function route() {
  if (!location.hash) return show('compose')
  try {
    if (location.href.length > maxLink) throw Error()
    read(decode(location.hash.slice(1)))
  } catch { invalid() }
}
reset()
window.addEventListener('hashchange', route)
route()
