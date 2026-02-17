export function safeNumber(n) {
  const x = Number(n)
  return Number.isFinite(x) ? x : 0
}

export function money(n) {
  return safeNumber(n).toFixed(2)
}

export function formatLongDate(d) {
  try {
    return d.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })
  } catch {
    return String(d)
  }
}