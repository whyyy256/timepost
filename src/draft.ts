// Keep the editable fields separate from generated links and received letters.
const key = 'timepost:draft:v1'
const fieldNames = ['to', 'title', 'sender', 'body', 'date', 'time'] as const

function confirmLeave(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

export function localDraft(form: HTMLFormElement, onRestore: () => void, onClear: () => void) {
  const fields = fieldNames.map(id => form.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)!)
  const status = document.getElementById('draftStatus')!
  const clear = document.getElementById('clearDraft') as HTMLButtonElement
  const defaultMessage = '草稿仅在此浏览器中以明文保存'
  let loaded = false
  let unsaved = false

  function report(message: string, canClear: boolean, warn = false) {
    clear.disabled = !canClear
    if (status.textContent !== message) status.textContent = message
    status.classList.toggle('warning', warn)
  }

  function guard(enabled: boolean) {
    unsaved = enabled
    if (enabled) window.addEventListener('beforeunload', confirmLeave)
    else window.removeEventListener('beforeunload', confirmLeave)
  }

  function restore() {
    if (loaded) return
    loaded = true
    let raw
    try {
      raw = localStorage.getItem(key)
    } catch {
      report('无法读取本地存储，请留意草稿保存状态。', true, true)
      return
    }
    if (raw === null) {
      report(defaultMessage, false)
      return
    }
    try {
      const data = JSON.parse(raw)
      if (!data || !fieldNames.every(name => typeof data[name] === 'string')) throw Error()
      for (const input of fields) input.value = data[input.id]
      onRestore()
      report('已恢复此浏览器中的草稿（明文）', true)
    } catch {
      report('本地草稿格式异常，无法恢复。可清除或重新填写。', true, true)
    }
  }

  function save() {
    const changed = fields.some(input => input.value !== input.defaultValue)
    const incomplete = fields.some(input => input.validity.badInput)
    try {
      if (changed || incomplete) {
        const values = Object.fromEntries(fields.map(input => [input.id, input.value]))
        localStorage.setItem(key, JSON.stringify(values))
      } else {
        localStorage.removeItem(key)
      }
    } catch {
      guard(changed || incomplete)
      report('自动保存失败，刷新或离开可能丢失修改。请先复制备份。', true, true)
      return
    }
    guard(incomplete)
    if (incomplete) report('请填完整日期和时间，未完成的输入无法恢复。', true, true)
    else report(changed ? '草稿已保存到此浏览器（明文）' : defaultMessage, changed)
  }

  function discard() {
    if (!window.confirm('确定清除草稿吗？已填写的内容和此浏览器中的草稿将被删除，无法恢复。')) return
    try {
      localStorage.removeItem(key)
      report('草稿已清除', false)
    } catch {
      report('已清空表单，但无法确认本地草稿已删除。请检查浏览器存储设置。', true, true)
    }
    guard(false)
    onClear()
  }

  form.addEventListener('input', save)
  form.addEventListener('change', save)

  // A second tab can replace or delete the single shared draft.
  window.addEventListener('storage', event => {
    if (!loaded || (event.key !== key && event.key !== null)) return
    if (!unsaved && event.newValue === null) {
      onClear()
      report('草稿已在其他页面清除', false)
      return
    }
    if (unsaved || form.closest('[hidden]')) {
      report('其他页面已更改本地草稿。继续编辑会覆盖该更改。', true, true)
      guard(true)
      return
    }
    form.reset()
    loaded = false
    restore()
  })

  return { restore, discard }
}
