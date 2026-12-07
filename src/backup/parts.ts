export function planParts(
  videos: { id: string; sizeBytes: number }[],
  maxBytes: number,
): string[][] {
  const parts: string[][] = [[]]
  let used = 0
  for (const v of videos) {
    const current = parts[parts.length - 1]
    if (current.length > 0 && used + v.sizeBytes > maxBytes) {
      parts.push([v.id])
      used = v.sizeBytes
    } else {
      current.push(v.id)
      used += v.sizeBytes
    }
  }
  return parts
}
