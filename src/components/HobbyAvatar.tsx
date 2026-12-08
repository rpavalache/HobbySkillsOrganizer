import './components.css'

const TONES = 6

/** Stable tone (0..5) for a hobby name, so each hobby keeps its colour. */
function hobbyTone(name: string): number {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return h % TONES
}

/** Pass `order` (the hobby's list position) so neighbouring hobbies never share a colour. */
export function HobbyAvatar({
  name,
  order,
  size = 'md',
}: {
  name: string
  order?: number
  size?: 'sm' | 'md' | 'lg'
}) {
  const tone = order === undefined ? hobbyTone(name) : ((order % TONES) + TONES) % TONES
  const initial = name.trim().charAt(0).toUpperCase() || '?'
  return (
    <span className={`hobby-avatar hobby-avatar--${size} tone-${tone}`} aria-hidden="true">
      {initial}
    </span>
  )
}
