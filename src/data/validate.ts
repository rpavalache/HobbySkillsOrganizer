export function requireName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Name is required')
  return trimmed
}
