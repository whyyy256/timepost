import './pickers.css'
import { beijing } from './time'

const byId = (id: string) => document.getElementById(id)!
const pad = (n: number) => String(n).padStart(2,'0')

function connect(id: string, trigger: string, dialog: HTMLDialogElement, render: () => void) {
  const input = byId(id) as HTMLInputElement
  const open = () => {
    dialog.showModal()
    render()
  }
  byId(trigger).onclick = open
  dialog.querySelector<HTMLButtonElement>('.pickerTop button')!.onclick = () => dialog.close()
  dialog.onclick = e => {
    const r = dialog.getBoundingClientRect()
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom))
      dialog.close()
  }
  input.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'F4') {
      e.preventDefault()
      open()
    }
  }
  // A tap opens the picker. Keyboard users can type directly or press Down.
  input.onclick = open
  input.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') event.preventDefault()
  })
  input.addEventListener('input', () => {
    const digits = input.value
    if (id === 'date' && /^\d{8}$/.test(digits))
      input.value = digits.slice(0,4) + '-' + digits.slice(4,6) + '-' + digits.slice(6)
    if (id === 'time' && /^\d{4}$/.test(digits))
      input.value = digits.slice(0,2) + ':' + digits.slice(2)
    byId('composeError').textContent = ''
  })
  return (value: string) => {
    input.value = value
    input.dispatchEvent(new Event('input', {bubbles:true}))
    dialog.close()
  }
}

function calendar() {
  const dialog = byId('calendarBox') as HTMLDialogElement
  const days = byId('days')
  const steps = dialog.querySelectorAll<HTMLButtonElement>('[data-step]')
  let today = ''
  let selected = ''
  let month = 0
  let firstMonth = 0
  const lastMonth = 2399 * 12 + 11
  const commit = connect('date','pickDate',dialog,() => {
    today = beijing(Date.now()).slice(0,10)
    selected = (byId('date') as HTMLInputElement).value
    const index = (date: string) => Number(date.slice(0,4)) * 12 + Number(date.slice(5,7)) - 1
    firstMonth = index(today)
    month = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(selected) && selected >= today && selected <= '2399-12-31'
      ? Math.min(index(selected),lastMonth) : firstMonth
    render()
    days.querySelector<HTMLButtonElement>('[aria-pressed=true], [tabindex="0"]')?.focus()
  })
  function render() {
    const year = Math.floor(month / 12)
    const m = month % 12
    byId('monthTitle').textContent = year + ' 年 ' + (m+1) + ' 月'
    for (const step of steps) {
      const next = month + Number(step.dataset.step)
      step.disabled = next < firstMonth || next > lastMonth
    }
    const start = new Date(Date.UTC(year,m,1)).getUTCDay()
    const length = new Date(Date.UTC(year,m+1,0)).getUTCDate()
    days.replaceChildren()
    for (let i = 0; i < start; i++) days.append(document.createElement('span'))
    for (let d = 1; d <= length; d++) {
      const value = year + '-' + pad(m+1) + '-' + pad(d)
      const b = document.createElement('button')
      b.textContent = String(d)
      b.disabled = value < today
      b.setAttribute('aria-label',value)
      b.setAttribute('aria-pressed',String(value === selected))
      if (value === today) b.setAttribute('aria-current','date')
      b.onclick = () => commit(value)
      days.append(b)
    }
    const active = days.querySelector('button:enabled[aria-pressed=true]') || days.querySelector('button:enabled')
    for (const b of days.querySelectorAll('button')) b.tabIndex = b === active ? 0 : -1
  }
  for (const step of steps) step.onclick = () => { month += Number(step.dataset.step); render() }
  byId('today').onclick = () => commit(beijing(Date.now()).slice(0,10))
  byId('clearDate').onclick = () => commit('')
  arrows(days,7)
}

function arrows(container: HTMLElement, columns: number) {
  container.onkeydown = event => {
    const offset = { ArrowDown: columns, ArrowUp: -columns, ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!offset) return
    event.preventDefault()
    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button:enabled'))
    const current = buttons.indexOf(event.target as HTMLButtonElement)
    const next = buttons[current + offset]
    if (!next || current < 0) return
    buttons[current].tabIndex = -1
    next.tabIndex = 0
    next.focus()
  }
}

function clock() {
  const dialog = byId('clockBox') as HTMLDialogElement
  const columns = [byId('hours'),byId('minutes')]
  const value = () => columns.map(c => c.querySelector('[aria-pressed=true]')?.textContent).join(':')
  const commit = connect('time','pickTime',dialog,() => {
    const time = (byId('time') as HTMLInputElement).value
    const values = /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time.split(':') : ['00','00']
    columns.forEach((column,index) => {
      const active = column.querySelectorAll('button')[Number(values[index])]
      select(column,active)
      column.scrollTop = active.offsetTop - (column.clientHeight - active.offsetHeight)/2
      if (index === 0) active.focus({preventScroll:true})
    })
  })
  function select(column: HTMLElement, active: HTMLButtonElement) {
    for (const b of column.querySelectorAll('button')) {
      b.setAttribute('aria-pressed',String(b === active))
      b.tabIndex = b === active ? 0 : -1
    }
    byId('applyClock').textContent = '确定 ' + value()
  }
  columns.forEach((column,index) => {
    for (let i = 0; i < (index ? 60 : 24); i++) {
      const b = document.createElement('button')
      b.textContent = pad(i)
      b.onclick = () => select(column,b)
      column.append(b)
    }
    arrows(column,1)
  })
  byId('applyClock').onclick = () => commit(value())
  byId('clearTime').onclick = () => commit('')
}

export function setupPickers() {
  calendar()
  clock()
}
