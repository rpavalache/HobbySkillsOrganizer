import { fireEvent, render, screen } from '@testing-library/react'
import { db } from '../data/db'
import { resetDb } from '../test/resetDb'
import { VideoPlayer } from './VideoPlayer'

beforeEach(async () => {
  await resetDb()
  vi.mocked(URL.revokeObjectURL).mockClear()
})

async function putVideo(id: string) {
  await db.videos.put({
    id,
    moveId: 'm1',
    blob: new Blob(['x'], { type: 'video/mp4' }),
    mimeType: 'video/mp4',
    fileName: 'a.mp4',
    sizeBytes: 1,
    createdAt: 1,
  })
}

describe('VideoPlayer', () => {
  it('renders an inline controllable video', async () => {
    await putVideo('v1')
    const { container } = render(<VideoPlayer videoId="v1" />)
    await vi.waitFor(() => expect(container.querySelector('video')).not.toBeNull())
    const video = container.querySelector('video')!
    expect(video).toHaveAttribute('controls')
    expect(video).toHaveAttribute('playsinline')
    expect(video).toHaveAttribute('preload', 'metadata')
    expect(video.getAttribute('src')).toMatch(/^blob:/)
  })

  it('shows a message when the video fails', async () => {
    await putVideo('v1')
    const { container } = render(<VideoPlayer videoId="v1" />)
    await vi.waitFor(() => expect(container.querySelector('video')).not.toBeNull())
    fireEvent.error(container.querySelector('video')!)
    expect(await screen.findByText("This video can't play on this device")).toBeInTheDocument()
  })

  it('shows Video missing for an unknown id', async () => {
    render(<VideoPlayer videoId="nope" />)
    expect(await screen.findByText('Video missing')).toBeInTheDocument()
  })

  it('revokes the object URL on unmount', async () => {
    await putVideo('v1')
    const { container, unmount } = render(<VideoPlayer videoId="v1" />)
    await vi.waitFor(() => expect(container.querySelector('video')).not.toBeNull())
    const url = container.querySelector('video')!.getAttribute('src')
    unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(url)
  })
})
