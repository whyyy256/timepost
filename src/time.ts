export function beijing(ms: number) {
  return new Date(ms + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
}

export function requested(date: string, time: string, now = Date.now()) {
  const ms = Date.parse(date + 'T' + time + ':00+08:00')
  if (!Number.isFinite(ms) || beijing(ms) !== date + ' ' + time + ':00')
    throw Error('请填写有效的北京时间。')
  if (ms < now + 15000) throw Error('请选择至少 15 秒后的时间。')
  return ms
}

export function countdown(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
  return Math.floor(seconds / 86400) + ' 天 ' + clock.map(n => String(n).padStart(2, '0')).join(':')
}
