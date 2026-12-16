import { inviteLink, inviteEmail } from './email'
import { postcard } from './postcard'

const element = (id: string) => document.getElementById(id)!
const input = (id: string) => element(id) as HTMLInputElement | HTMLTextAreaElement

export function setupShare() {
  const dialog = element('shareDialog') as HTMLDialogElement
  const form = element('shareForm') as HTMLFormElement
  const email = input('shareEmail')
  const error = element('shareError')
  const preview = element('sharePreview')
  const image = element('shareImage') as HTMLImageElement
  const save = element('saveImage') as HTMLAnchorElement

  function edit() {
    form.hidden = false
    preview.hidden = true
    error.textContent = ''
    image.removeAttribute('src')
    save.removeAttribute('href')
    if (dialog.open) email.focus()
  }

  element('share').onclick = () => dialog.showModal()
  element('editEmail').onclick = edit
  dialog.onclose = () => {
    form.reset()
    edit()
  }
  email.oninput = () => { error.textContent = '' }
  form.onsubmit = event => {
    event.preventDefault()
    let link: string
    try { link = inviteLink(email.value) }
    catch {
      error.textContent = '请填写一个有效的邮箱地址。'
      email.focus()
      return
    }
    try {
      const data = postcard(email.value, link)
      save.href = image.src = data
      form.hidden = true
      preview.hidden = false
      save.focus({preventScroll:true})
      dialog.scrollTop = 0
    } catch {
      error.textContent = '图片生成失败，请换用新版浏览器重试。'
    }
  }
  input('to').addEventListener('input', hideInvite)
}

export function hideInvite() {
  element('inviteNotice').hidden = true
  element('inviteText').textContent = ''
  element('inviteActions').hidden = true
  element('acceptInvite').onclick = null
}

export function receiveInvite(hash: string) {
  const to = input('to')
  const notice = element('inviteNotice')
  const message = element('inviteText')
  notice.hidden = false
  let email: string
  try { email = inviteEmail(hash) }
  catch {
    message.textContent = '分享图中的邮箱无效，请向对方确认地址。'
    return
  }

  function apply() {
    to.value = email
    to.dispatchEvent(new Event('input', { bubbles: true }))
    notice.hidden = false
    message.textContent = '已填入分享图中的邮箱，请核对收件人。'
  }

  // An incoming link must never silently redirect an existing letter.
  if (to.value !== email && ['to', 'title', 'sender', 'body'].some(id => input(id).value)) {
    message.textContent = '已有草稿。要将这封信的收件人改为 ' + email + ' 吗？'
    element('inviteActions').hidden = false
    element('acceptInvite').onclick = apply
    element('declineInvite').onclick = hideInvite
  } else apply()
}
