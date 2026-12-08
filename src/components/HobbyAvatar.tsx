import './components.css'

const TONES = 6

/** Stable tone (0..5) for a hobby name, so each hobby keeps its colour. */
export function hobbyTone(name: string): number {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return h % TONES
}

export function HobbyAvatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initial = name.trim().charAt(0).toUpperCase() || '?'
  return (
    <span className={`hobby-avatar hobby-avatar--${size} tone-${hobbyTone(name)}`} aria-hidden="true">
      {initial}
    </span>
  )
}
