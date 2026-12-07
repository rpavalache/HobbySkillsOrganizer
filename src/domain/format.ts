const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function formatBytes(n: number): string {
  let value = n
  let i = 0
  while (value >= 1024 && i < UNITS.length - 1) {
    value /= 1024
    i++
  }
  const text = i === 0 ? String(value) : value.toFixed(1).replace(/\.0$/, '')
  return `${text} ${UNITS[i]}`
}
