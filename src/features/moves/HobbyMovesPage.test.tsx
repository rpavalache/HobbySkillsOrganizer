import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../../data/db'
import { createMove } from '../../data/moves'
import { ensureSeeded } from '../../data/seed'
import { resetDb } from '../../test/resetDb'
import { HobbyMovesPage } from './HobbyMovesPage'

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/hobby/:hobbyId" element={<HobbyMovesPage />} />
        <Route path="/moves/:moveId" element={<p>detail page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

let bachataId: string
let salsaId: string
let closeId: string

beforeEach(async () => {
  await resetDb()
  await ensureSeeded()
  bachataId = (await db.hobbies.filter((h) => h.name === 'Bachata').first())!.id
  salsaId = (await db.hobbies.filter((h) => h.name === 'Salsa').first())!.id
  closeId = (await db.categories.filter((c) => c.hobbyId === bachataId && c.name === 'Close position').first())!.id
})

async function seedMoves() {
  await createMove({ hobbyId: bachataId, name: 'Hip roll', categoryId: closeId, level: 'basic', status: 'learning' })
  await createMove({ hobbyId: bachataId, name: 'Dip', categoryId: closeId, level: 'advanced', status: 'learned' })
  await createMove({ hobbyId: bachataId, name: 'Mystery', status: 'to_learn' })
}

describe('HobbyMovesPage', () => {
  it('groups moves by category with Uncategorized last and shows counts', async () => {
    await seedMoves()
    renderAt(`/hobby/${bachataId}`)
    expect(await screen.findByRole('heading', { name: 'Bachata' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Close position',
      'Uncategorized',
    ])
    expect(screen.getByText('1 learned · 1 learning · 1 to learn')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Hip roll' })).toHaveAttribute('href', expect.stringMatching(/^\/moves\//))
  })

  it('filters by search, level and status', async () => {
    await seedMoves()
    const user = userEvent.setup()
    renderAt(`/hobby/${bachataId}`)
    await user.type(await screen.findByLabelText('Search'), 'hip')
    expect(screen.getByRole('link', { name: 'Hip roll' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Dip' })).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText('Search'))
    await user.selectOptions(screen.getByLabelText('Level'), 'No level')
    expect(screen.getAllByRole('link', { name: /Hip roll|Dip|Mystery/ }).map((l) => l.textContent)).toEqual(['Mystery'])
    await user.selectOptions(screen.getByLabelText('Level'), 'All levels')
    await user.selectOptions(screen.getByLabelText('Status'), 'Learned')
    expect(screen.getAllByRole('link', { name: /Hip roll|Dip|Mystery/ }).map((l) => l.textContent)).toEqual(['Dip'])
    await user.type(screen.getByLabelText('Search'), 'zzz')
    expect(screen.getByText('No moves match these filters')).toBeInTheDocument()
  })

  it('persists a status change from the pill', async () => {
    const m = await createMove({ hobbyId: bachataId, name: 'Hip roll', status: 'learning' })
    const user = userEvent.setup()
    renderAt(`/hobby/${bachataId}`)
    await user.click(await screen.findByRole('button', { name: 'Learning' }))
    await waitFor(async () => expect((await db.moves.get(m.id))!.status).toBe('learned'))
    expect(await screen.findByRole('button', { name: 'Learned' })).toBeInTheDocument()
    expect(screen.getByText('1 learned · 0 learning · 0 to learn')).toBeInTheDocument()
  })

  it('shows a video indicator and a breakdown', async () => {
    const m = await createMove({ hobbyId: bachataId, name: 'Hip roll', categoryId: closeId, level: 'basic' })
    await db.moves.update(m.id, { videoIds: ['v1'] })
    renderAt(`/hobby/${bachataId}`)
    expect(await screen.findByLabelText('Has video')).toBeInTheDocument()
    const details = screen.getByText('Breakdown').closest('details')!
    expect(within(details).getByRole('table', { name: 'By category' })).toBeInTheDocument()
    expect(within(details).getByRole('table', { name: 'By level' })).toBeInTheDocument()
  })

  it('shows empty state and not-found state', async () => {
    const view = renderAt(`/hobby/${salsaId}`)
    expect(await screen.findByText('No moves yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+ New move' })).toHaveAttribute('href', `/moves/new?hobby=${salsaId}`)
    view.unmount()
    renderAt('/hobby/nope')
    expect(await screen.findByText('Hobby not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
  })
})
