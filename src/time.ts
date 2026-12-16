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

// Calendar arithmetic uses Beijing wall time even if the device is in another zone.
export function presetTime(kind: 'newYear' | 'year' | 'fiveYears' | 'birthday', now = Date.now(), birthday = '') {
  const local = beijing(now)
  const year = Number(local.slice(0, 4))
  if (kind === 'newYear') {
    const next = year + (Date.parse(`${year + 1}-01-01T00:00:00+08:00`) < now + 15000 ? 2 : 1)
    return `${next}-01-01 00:00`
  }
  if (kind === 'birthday') {
    if (!/^\d{2}-\d{2}$/.test(birthday)) throw Error('请选择生日的月份和日期。')
    for (let y = year; y <= year + 8; y++) {
      const date = `${y}-${birthday}`
      const ms = Date.parse(date + 'T00:00:00+08:00')
      if (ms >= now + 15000 && beijing(ms).startsWith(date)) return date + ' 00:00'
    }
    throw Error('请检查生日的月份和日期。')
  }
  const targetYear = year + (kind === 'year' ? 1 : 5)
  const monthDay = local.slice(5,10)
  const leapDay = monthDay === '02-29' && new Date(Date.UTC(targetYear, 1, 29)).getUTCMonth() !== 1
  return `${targetYear}-${leapDay ? '02-28' : monthDay} ${local.slice(11,16)}`
}
