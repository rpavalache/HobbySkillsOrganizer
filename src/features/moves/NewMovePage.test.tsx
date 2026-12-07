import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { db } from '../../data/db'
import { setMeta } from '../../data/meta'
import { ensureSeeded } from '../../data/seed'
import { resetDb } from '../../test/resetDb'
import { NewMovePage } from './NewMovePage'
import { MoveDetailPage } from './MoveDetailPage'
import * as videos from '../../data/videos'

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{loc.pathname}</div>
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Where />
      <Routes>
        <Route path="/moves/new" element={<NewMovePage />} />
        <Route path="/moves/:moveId" element={<MoveDetailPage />} />
        <Route path="/hobby/:hobbyId" element={<p>hobby page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

let bachataId: string
let salsaId: string

beforeEach(async () => {
  await resetDb()
  await ensureSeeded()
  bachataId = (await db.hobbies.filter((h) => h.name === 'Bachata').first())!.id
  salsaId = (await db.hobbies.filter((h) => h.name === 'Salsa').first())!.id
  vi.restoreAllMocks()
})

describe('NewMovePage', () => {
  it('saves a move with only a name, using the last hobby', async () => {
    await setMeta('lastHobbyId', bachataId)
    const user = userEvent.setup()
    renderAt('/moves/new')
    await user.type(await screen.findByLabelText('Name'), 'Hip roll')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const [m] = await db.moves.toArray()
    expect(m).toMatchObject({ name: 'Hip roll', hobbyId: bachataId, status: 'learning' })
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(`/moves/${m.id}`))
    expect(await screen.findByRole('heading', { name: 'Hip roll' })).toBeInTheDocument()
  })

  it('prefers the ?hobby param and disables Save for a blank name', async () => {
    await setMeta('lastHobbyId', bachataId)
    renderAt(`/moves/new?hobby=${salsaId}`)
    expect(await screen.findByLabelText('Hobby')).toHaveValue(salsaId)
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('resets category to Uncategorized when the hobby changes', async () => {
    const user = userEvent.setup()
    renderAt(`/moves/new?hobby=${salsaId}`)
    const category = await screen.findByLabelText('Category')
    const first = (await db.categories.where({ hobbyId: salsaId }).first())!
    await screen.findByRole('option', { name: first.name })
    await user.selectOptions(category, first.id)
    expect(category).toHaveValue(first.id)
    await user.selectOptions(screen.getByLabelText('Hobby'), bachataId)
    expect(screen.getByLabelText('Category')).toHaveValue('')
  })

  it('skips a declined large video but still saves the move and other videos', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const big = new File(['x'], 'clip.mov', { type: 'video/quicktime' })
    Object.defineProperty(big, 'size', { value: 412 * 1024 * 1024 })
    const small = new File(['y'], 'ok.mp4', { type: 'video/mp4' })
    const user = userEvent.setup()
    renderAt('/moves/new')
    await user.type(await screen.findByLabelText('Name'), 'Move')
    await user.upload(screen.getByLabelText('Videos'), [big, small])
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect(await db.moves.count()).toBe(1))
    expect(confirm).toHaveBeenCalledWith('clip.mov is 412 MB. Save it anyway?')
    await waitFor(async () => expect(await db.videos.count()).toBe(1))
    expect((await db.videos.toArray())[0].fileName).toBe('ok.mp4')
  })

  it('shows the storage-full message on the detail page', async () => {
    vi.spyOn(videos, 'addVideo').mockRejectedValue(new videos.StorageFullError())
    const user = userEvent.setup()
    renderAt('/moves/new')
    await user.type(await screen.findByLabelText('Name'), 'Move')
    await user.upload(screen.getByLabelText('Videos'), new File(['y'], 'ok.mp4', { type: 'video/mp4' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Not enough storage to save this video')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/moves\/.+/)
    expect(await screen.findByText('Not in any path.')).toBeInTheDocument()
  })
})

describe('MoveDetailPage', () => {
  it('shows Move not found for an unknown id', async () => {
    renderAt('/moves/nope')
    expect(await screen.findByText('Move not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
  })

  async function seedMove() {
    const { createMove } = await import('../../data/moves')
    return createMove({ hobbyId: salsaId, name: 'Cross body' })
  }

  it('saves field changes immediately and ignores a blank name', async () => {
    const m = await seedMove()
    const user = userEvent.setup()
    renderAt(`/moves/${m.id}`)
    await user.selectOptions(await screen.findByLabelText('Level'), 'advanced')
    await waitFor(async () => expect((await db.moves.get(m.id))!.level).toBe('advanced'))
    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.tab()
    expect(screen.getByLabelText('Name')).toHaveValue('Cross body')
    expect((await db.moves.get(m.id))!.name).toBe('Cross body')
    await user.clear(name)
    await user.type(name, 'Cross body lead')
    await user.tab()
    await waitFor(async () => expect((await db.moves.get(m.id))!.name).toBe('Cross body lead'))
  })

  it('deletes the move after confirm', async () => {
    const m = await seedMove()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt(`/moves/${m.id}`)
    await user.click(await screen.findByRole('button', { name: 'Delete move' }))
    expect(confirm).toHaveBeenCalledWith('Delete this move and its videos?')
    await waitFor(async () => expect(await db.moves.count()).toBe(0))
    expect(await screen.findByText('hobby page')).toBeInTheDocument()
  })
})
