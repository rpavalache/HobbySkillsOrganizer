import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../../data/db'
import { setMeta } from '../../data/meta'
import { createMove } from '../../data/moves'
import { addStep, createPath } from '../../data/paths'
import { ensureSeeded } from '../../data/seed'
import { resetDb } from '../../test/resetDb'
import { HomePage } from './HomePage'

const NOW = 1_800_000_000_000
const DAY = 86_400_000

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage now={NOW} />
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
})

describe('HomePage', () => {
  it('shows a hobby card with counts, link and progress bar', async () => {
    await createMove({ hobbyId: bachataId, name: 'Hip roll', status: 'learning' })
    await createMove({ hobbyId: bachataId, name: 'Dip', status: 'learned' })
    renderHome()
    const link = await screen.findByRole('link', { name: 'Bachata' })
    expect(link).toHaveAttribute('href', `/hobby/${bachataId}`)
    expect(screen.getByText('1 learned · 1 learning · 0 to learn')).toBeInTheDocument()
    const bar = screen.getByRole('progressbar', { name: 'Bachata progress' })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '2')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
  })

  it('renders an empty bar for a hobby with no moves', async () => {
    renderHome()
    const bar = await screen.findByRole('progressbar', { name: 'Salsa progress' })
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '0')
    expect(salsaId).toBeTruthy()
  })

  it('lists the next move of an unfinished path under Continue', async () => {
    const a = await createMove({ hobbyId: bachataId, name: 'Basic step', status: 'learned' })
    const b = await createMove({ hobbyId: bachataId, name: 'Hip roll', status: 'to_learn' })
    const path = await createPath(bachataId, 'Beginner path')
    await addStep(path.id, a.id)
    await addStep(path.id, b.id)
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Continue' })).toBeInTheDocument()
    expect(screen.getByText('Beginner path')).toBeInTheDocument()
    expect(screen.getByText('Next: Hip roll')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Beginner path/ })).toHaveAttribute('href', `/paths/${path.id}`)
  })

  it('hides Continue when there is nothing to continue', async () => {
    renderHome()
    await screen.findByRole('link', { name: 'Bachata' })
    expect(screen.queryByRole('heading', { name: 'Continue' })).not.toBeInTheDocument()
  })

  it('shows the backup reminder when never exported', async () => {
    renderHome()
    const banner = await screen.findByRole('link', { name: 'Back up your moves — last backup: never' })
    expect(banner).toHaveAttribute('href', '/settings')
  })

  it('shows days since the last backup when older than 30 days', async () => {
    await setMeta('lastExportAt', NOW - 45.5 * DAY)
    renderHome()
    expect(await screen.findByText('Back up your moves — last backup: 45 days ago')).toBeInTheDocument()
  })

  it('hides the reminder when exported today', async () => {
    await setMeta('lastExportAt', NOW - 1000)
    renderHome()
    await screen.findByRole('link', { name: 'Bachata' })
    expect(screen.queryByText(/Back up your moves/)).not.toBeInTheDocument()
  })
})
