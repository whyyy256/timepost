// The preference is separate so opting out never requires storing letter contents.
const key = 'timepost:draft:v1'
const preference = 'timepost:autosave'
const fieldNames = ['to', 'title', 'sender', 'body', 'date', 'time'] as const

function confirmLeave(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

export function localDraft(form: HTMLFormElement, onRestore: () => void, onClear: () => void) {
  const fields = fieldNames.map(id => form.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)!)
  const status = document.getElementById('draftStatus')!
  const warning = document.getElementById('draftWarning')!
  const toggle = document.getElementById('autosave') as HTMLInputElement
  let loaded = false
  let unsaved = false
  let offError = ''

  function report(problem = '') {
    const message = toggle.checked ? '仅在本机以明文保存' : '仅本页保留，刷新会丢失'
    if (status.textContent !== message) status.textContent = message
    if (warning.textContent !== problem) warning.textContent = problem
  }

  function hasStoredDraft() {
    try { return localStorage.getItem(key) !== null }
    catch { return true }
  }

  function guard(enabled: boolean) {
    unsaved = enabled
    if (enabled) window.addEventListener('beforeunload', confirmLeave)
    else window.removeEventListener('beforeunload', confirmLeave)
  }

  function changed() {
    return fields.some(input => input.value !== input.defaultValue || input.validity.badInput)
  }

  function memoryOnly() {
    toggle.checked = false
    const dirty = changed()
    guard(dirty)
    report(offError)
  }

  function restore() {
    if (loaded) return
    loaded = true
    let raw
    try {
      if (localStorage.getItem(preference) === 'off') {
        if (localStorage.getItem(key) !== null) offError = '旧草稿仍在本机，请清除'
        return memoryOnly()
      }
      raw = localStorage.getItem(key)
    } catch {
      offError = '无法读取本地存储，仅本页保留'
      return memoryOnly()
    }
    if (raw === null) {
      report()
      return
    }
    try {
      const data = JSON.parse(raw)
      if (!data || !fieldNames.every(name => typeof data[name] === 'string')) throw Error()
      for (const input of fields) input.value = data[input.id]
      onRestore()
      report()
    } catch {
      report('本地草稿格式异常，无法恢复。可清除或重新填写。')
    }
  }

  function save() {
    if (!toggle.checked) return memoryOnly()
    const dirty = changed()
    const incomplete = fields.some(input => input.validity.badInput)
    try {
      if (localStorage.getItem(preference) === 'off') return memoryOnly()
      if (dirty) {
        const values = Object.fromEntries(fields.map(input => [input.id, input.value]))
        localStorage.setItem(key, JSON.stringify(values))
      } else {
        localStorage.removeItem(key)
      }
    } catch {
      guard(dirty)
      report('自动保存失败，请先复制备份。')
      return
    }
    guard(incomplete)
    if (incomplete) report('请填完整日期和时间，未完成的输入无法恢复。')
    else report()
  }

  toggle.onchange = () => {
    offError = ''
    if (!toggle.checked) {
      if (hasStoredDraft() && !window.confirm('关闭自动保存将删除本机已存的草稿，当前填写的内容会保留到离开页面。确定关闭吗？')) {
        toggle.checked = true
        return
      }
      try { localStorage.setItem(preference, 'off') }
      catch { offError = '仅本页关闭，下次请检查开关' }
      try { localStorage.removeItem(key) }
      catch { offError = '仅本页关闭，旧草稿可能仍在本机' }
      memoryOnly()
    } else {
      try { localStorage.removeItem(preference) }
      catch {
        offError = '无法启用本地存储，仅本页保留'
        return memoryOnly()
      }
      save()
    }
  }

  function discard() {
    if (!window.confirm('确定清除草稿吗？已填写的内容和此浏览器中的草稿将被删除，无法恢复。')) return
    guard(false)
    onClear()
    try {
      localStorage.removeItem(key)
      if (!toggle.checked) {
        offError = localStorage.getItem(preference) === 'off' ? '' : '仅本页关闭，下次请检查开关'
        return memoryOnly()
      }
      report()
    } catch {
      report('已清空表单，但无法确认本地草稿已删除。请检查浏览器存储设置。')
    }
  }

  form.addEventListener('input', save)
  form.addEventListener('change', save)

  window.addEventListener('storage', event => {
    if (!loaded) return
    if (event.key === preference && event.newValue === 'off') return memoryOnly()
    // Never opt a private tab back into saving because another tab enabled it.
    if (!toggle.checked || (event.key !== key && event.key !== null)) return
    if (!unsaved && event.newValue === null) {
      onClear()
      report()
      return
    }
    if (unsaved || form.closest('[hidden]')) {
      report('其他页面已更改本地草稿。继续编辑会覆盖该更改。')
      guard(true)
      return
    }
    form.reset()
    loaded = false
    restore()
  })

  return { restore, discard }
}
