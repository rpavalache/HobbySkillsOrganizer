import { useEffect, useState } from 'react'
import { getVideo } from '../data/videos'
import './components.css'

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; url: string }

export function VideoPlayer({ videoId }: { videoId: string }) {
  // key resets state when the video changes
  return <Player key={videoId} videoId={videoId} />
}

function Player({ videoId }: { videoId: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let url: string | null = null
    getVideo(videoId).then(
      (record) => {
        if (cancelled) return
        if (!record) return setState({ kind: 'missing' })
        url = URL.createObjectURL(record.blob)
        setState({ kind: 'ready', url })
      },
      () => !cancelled && setState({ kind: 'missing' }),
    )
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [videoId])

  if (state.kind === 'loading') return <div className="video-player video-player--note">Loading video…</div>
  if (state.kind === 'missing') return <div className="video-player video-player--note">Video missing</div>
  if (failed) {
    return <div className="video-player video-player--note">This video can't play on this device</div>
  }
  return (
    <video
      className="video-player"
      controls
      playsInline
      muted={false}
      preload="metadata"
      src={state.url}
      onError={() => setFailed(true)}
    />
  )
}
