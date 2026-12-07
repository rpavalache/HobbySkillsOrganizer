import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { db } from '../../data/db'
import { setMeta } from '../../data/meta'
import { ensureSeeded } from '../../data/seed'
import { resetDb } from '../../test/resetDb'
import { NewMovePage } from './NewMovePage'
import { MoveDetailPage } from './MoveDetailPage'
import * as videos from '../../data/videos'
import * as moves from '../../data/moves'

function Where() {
  const loc = useLocation()
  return (
    <>
      <div data-testid="where">{loc.pathname}</div>
      <div data-testid="state">{JSON.stringify(loc.state)}</div>
    </>
  )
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
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('null'))
    expect(screen.getByText('Not enough storage to save this video')).toBeInTheDocument()
  })
})

describe('NewMovePage history', () => {
  it('replaces the form in history so Back skips it', async () => {
    const user = userEvent.setup()
    function Back() {
      const navigate = useNavigate()
      return <button onClick={() => navigate(-1)}>back</button>
    }
    render(
      <MemoryRouter initialEntries={['/', '/moves/new']} initialIndex={1}>
        <Where />
        <Back />
        <Routes>
          <Route path="/" element={<p>home page</p>} />
          <Route path="/moves/new" element={<NewMovePage />} />
          <Route path="/moves/:moveId" element={<MoveDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )
    await user.type(await screen.findByLabelText('Name'), 'Hip roll')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { name: 'Hip roll' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'back' }))
    expect(await screen.findByText('home page')).toBeInTheDocument()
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

  it('shows an error when the move cannot be loaded', async () => {
    const m = await seedMove()
    vi.spyOn(db.moves, 'get').mockRejectedValue(new Error('boom'))
    renderAt(`/moves/${m.id}`)
    expect(await screen.findByText('Could not load this move')).toBeInTheDocument()
  })

  it('shows a notice when a change cannot be saved', async () => {
    const m = await seedMove()
    vi.spyOn(moves, 'updateMove').mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    renderAt(`/moves/${m.id}`)
    await user.selectOptions(await screen.findByLabelText('Level'), 'advanced')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your change')
  })

  it('disables Add video and shows progress while a video saves', async () => {
    const m = await seedMove()
    let finish!: () => void
    vi.spyOn(videos, 'addVideo').mockImplementation(
      () => new Promise((resolve) => (finish = () => resolve(undefined as never))),
    )
    const user = userEvent.setup()
    renderAt(`/moves/${m.id}`)
    const input = await screen.findByLabelText('Add video')
    await user.upload(input, new File(['y'], 'ok.mp4', { type: 'video/mp4' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Saving video…')
    expect(screen.getByLabelText('Add video')).toBeDisabled()
    finish()
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Add video')).toBeEnabled()
  })

  it('shows the new move when navigating between moves', async () => {
    const a = await seedMove()
    const { createMove } = await import('../../data/moves')
    const b = await createMove({ hobbyId: salsaId, name: 'Hammerlock' })
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[`/moves/${a.id}`]}>
        <Link to={`/moves/${b.id}`}>go to b</Link>
        <Routes>
          <Route path="/moves/:moveId" element={<MoveDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Cross body' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'go to b' }))
    expect(await screen.findByRole('heading', { name: 'Hammerlock' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Hammerlock')
  })
})
