import { render, screen } from '@testing-library/react'
import App from './App'
import { resetDb } from '../test/resetDb'

beforeEach(async () => {
  await resetDb()
  window.location.hash = ''
})

it('seeds, then shows navigation and the home page', async () => {
  render(<App />)
  // Sidebar and tab bar both render; CSS shows one per breakpoint.
  expect(await screen.findAllByRole('link', { name: 'Settings' })).toHaveLength(2)
  expect(screen.getAllByRole('link', { name: 'Home' })).toHaveLength(2)
  expect(screen.getByRole('link', { name: 'New move' })).toHaveAttribute('href', '#/moves/new')
  expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
  expect(await screen.findAllByRole('link', { name: 'Salsa' })).not.toHaveLength(0)
})
