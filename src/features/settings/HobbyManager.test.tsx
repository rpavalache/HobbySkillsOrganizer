import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../data/db'
import { addCategory } from '../../data/hobbies'
import { createMove } from '../../data/moves'
import { ensureSeeded } from '../../data/seed'
import { resetDb } from '../../test/resetDb'
import { HobbyManager } from './HobbyManager'

afterEach(() => {
  vi.restoreAllMocks()
})

beforeEach(async () => {
  await resetDb()
  await ensureSeeded()
})

describe('HobbyManager', () => {
  it('deleting a category keeps its moves as Uncategorized', async () => {
    const hobby = (await db.hobbies.toCollection().first())!
    const cat = await addCategory(hobby.id, 'Custom cat')
    const move = await createMove({ hobbyId: hobby.id, categoryId: cat.id, name: 'Spin' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<HobbyManager />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Delete category Custom cat' }))
    expect(confirm).toHaveBeenCalledWith('Its moves will become Uncategorized.')
    await vi.waitFor(async () => expect(await db.categories.get(cat.id)).toBeUndefined())
    expect((await db.moves.get(move.id))!.categoryId).toBeNull()
  })

  it('confirms hobby delete with counts and adds a hobby', async () => {
    const hobby = (await db.hobbies.toCollection().first())!
    await createMove({ hobbyId: hobby.id, name: 'Spin' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<HobbyManager />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: `Delete hobby ${hobby.name}` }))
    expect(confirm).toHaveBeenCalledWith(
      `Delete ${hobby.name} with 1 moves, 0 paths and 0 videos? This can't be undone.`,
    )
    expect(await db.hobbies.get(hobby.id)).toBeDefined()
    await user.type(screen.getByLabelText('New hobby'), 'Judo')
    await user.click(within(screen.getByLabelText('New hobby').closest('form')!).getByRole('button', { name: 'Add' }))
    expect(await screen.findByDisplayValue('Judo')).toBeInTheDocument()
  })
})
