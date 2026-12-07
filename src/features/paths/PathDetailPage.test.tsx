import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../../data/db'
import { createMove } from '../../data/moves'
import { addStep, createPath } from '../../data/paths'
import { ensureSeeded } from '../../data/seed'
import { resetDb } from '../../test/resetDb'
import { PathDetailPage } from './PathDetailPage'
import { PathsPage } from './PathsPage'

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/paths" element={<PathsPage />} />
        <Route path="/paths/:pathId" element={<PathDetailPage />} />
        <Route path="/moves/:moveId" element={<p>move page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

let hobbyId: string
let pathId: string
let ids: string[]

beforeEach(async () => {
  await resetDb()
  await ensureSeeded()
  hobbyId = (await db.hobbies.filter((h) => h.name === 'Bachata').first())!.id
  const a = await createMove({ hobbyId, name: 'Basic step', status: 'learned', level: 'basic' })
  const b = await createMove({ hobbyId, name: 'Hip roll', status: 'learning' })
  const c = await createMove({ hobbyId, name: 'Dip', status: 'to_learn' })
  await createMove({ hobbyId, name: 'Spare move', status: 'to_learn' })
  ids = [a.id, b.id, c.id]
  const path = await createPath(hobbyId, 'Beginner route', 'Start here')
  pathId = path.id
  for (const id of ids) await addStep(pathId, id)
})

const stepsOf = async () => (await db.paths.get(pathId))!.steps

describe('PathDetailPage', () => {
  it('shows markers, progress and the next step', async () => {
    renderAt(`/paths/${pathId}`)
    expect(await screen.findByRole('heading', { name: 'Beginner route' })).toBeInTheDocument()
    expect(screen.getByText('1 / 3 learned')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    const items = screen.getAllByRole('listitem')
    expect(within(items[0]).getByLabelText('Learned')).toHaveTextContent('✓')
    expect(within(items[1]).getByLabelText('Next')).toHaveTextContent('▶')
    expect(within(items[1]).getByText('Next', { selector: '.step__next-text' })).toBeInTheDocument()
    expect(within(items[2]).getByLabelText('Not yet')).toHaveTextContent('○')
  })

  it('reorders with Move down', async () => {
    const user = userEvent.setup()
    renderAt(`/paths/${pathId}`)
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.click(screen.getAllByRole('button', { name: 'Move down' })[0])
    await waitFor(async () => expect(await stepsOf()).toEqual([ids[1], ids[0], ids[2]]))
    expect(screen.getAllByRole('button', { name: 'Move up' })[0]).toBeDisabled()
  })

  it('adds a new move as a to_learn step', async () => {
    const user = userEvent.setup()
    renderAt(`/paths/${pathId}`)
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.type(screen.getByLabelText('New move name'), 'Body wave')
    await user.selectOptions(screen.getByLabelText('Level'), 'Basic')
    await user.click(screen.getByRole('button', { name: 'Add new move' }))
    await waitFor(async () => expect(await stepsOf()).toHaveLength(4))
    const move = (await db.moves.get((await stepsOf())[3]))!
    expect(move).toMatchObject({ name: 'Body wave', status: 'to_learn', level: 'basic' })
    expect(await screen.findByRole('link', { name: 'Body wave' })).toBeInTheDocument()
  })

  it('adds an existing move via search', async () => {
    const user = userEvent.setup()
    renderAt(`/paths/${pathId}`)
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.type(screen.getByLabelText('Find a move'), 'spare')
    const picker = screen.getByRole('list', { name: 'Moves to add' })
    expect(within(picker).getByText('Spare move')).toBeInTheDocument()
    expect(within(picker).getAllByRole('listitem')).toHaveLength(1)
    await user.click(within(picker).getByRole('button', { name: 'Add' }))
    const spare = (await db.moves.filter((m) => m.name === 'Spare move').first())!
    await waitFor(async () => expect(await stepsOf()).toEqual([...ids, spare.id]))
  })

  it('Remove keeps the move in the db', async () => {
    const user = userEvent.setup()
    renderAt(`/paths/${pathId}`)
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[0])
    await waitFor(async () => expect(await stepsOf()).toEqual([ids[1], ids[2]]))
    expect(await db.moves.get(ids[0])).toBeDefined()
  })

  it('still lists and removes a step whose move moved to another hobby', async () => {
    const salsa = (await db.hobbies.filter((h) => h.name === 'Salsa').first())!
    await db.moves.update(ids[1], { hobbyId: salsa.id })
    const user = userEvent.setup()
    renderAt(`/paths/${pathId}`)
    expect(await screen.findByRole('link', { name: 'Hip roll' })).toBeInTheDocument()
    expect(screen.getByText('1 / 3 learned')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const picker = screen.getByRole('list', { name: 'Moves to add' })
    expect(within(picker).queryByText('Hip roll')).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1])
    await waitFor(async () => expect(await stepsOf()).toEqual([ids[0], ids[2]]))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Hip roll' })).not.toBeInTheDocument())
  })

  it('Delete path removes the path and keeps moves', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt(`/paths/${pathId}`)
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Delete path' }))
    expect(window.confirm).toHaveBeenCalledWith('Delete this path? Its moves are kept.')
    expect(await screen.findByRole('heading', { name: 'Paths' })).toBeInTheDocument()
    expect(await db.paths.get(pathId)).toBeUndefined()
    expect(await db.moves.count()).toBe(4)
  })

  it('shows not found for unknown path', async () => {
    renderAt('/paths/nope')
    expect(await screen.findByText('Path not found')).toBeInTheDocument()
  })
})

describe('PathsPage', () => {
  it('lists paths with progress, filters by hobby and creates a path', async () => {
    const user = userEvent.setup()
    renderAt('/paths')
    expect(await screen.findByRole('link', { name: 'Beginner route' })).toBeInTheDocument()
    expect(screen.getByText('1 / 3 learned')).toBeInTheDocument()
    const salsa = (await db.hobbies.filter((h) => h.name === 'Salsa').first())!
    await user.selectOptions(screen.getByLabelText('Hobby'), salsa.name)
    expect(await screen.findByText('No paths yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New path' }))
    await user.type(screen.getByLabelText('Name'), 'Salsa basics')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('heading', { name: 'Salsa basics' })).toBeInTheDocument()
    expect((await db.paths.filter((p) => p.name === 'Salsa basics').first())!.hobbyId).toBe(salsa.id)
  })
})
