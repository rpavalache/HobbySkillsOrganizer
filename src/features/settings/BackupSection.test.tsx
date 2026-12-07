import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strToU8, zipSync } from 'fflate'
import { db } from '../../data/db'
import { createMove } from '../../data/moves'
import { ensureSeeded } from '../../data/seed'
import { setMeta } from '../../data/meta'
import * as exportMod from '../../backup/export'
import { getLastExportAt } from '../../backup/export'
import { saveFile } from '../../backup/share'
import { resetDb } from '../../test/resetDb'
import { SettingsPage } from './SettingsPage'

vi.mock('../../backup/share', () => ({ saveFile: vi.fn() }))

const NOT_BACKUP = 'This file is not a Hobby Skills backup'

function zipFile(files: Record<string, string>, name = 'backup.zip'): File {
  const file = new File([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))) as BlobPart], name, {
    type: 'application/zip',
  })
  // jsdom's Blob lacks arrayBuffer()
  if (!file.arrayBuffer) {
    file.arrayBuffer = () =>
      new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(r.result as ArrayBuffer)
        r.onerror = () => reject(r.error)
        r.readAsArrayBuffer(file)
      })
  }
  return file
}

function backupJson() {
  return JSON.stringify({
    schemaVersion: 1,
    exportId: 'e1',
    exportedAt: 1,
    hobbies: [{ id: 'h1', name: 'Salsa', order: 0, createdAt: 1 }],
    categories: [],
    moves: [
      { id: 'm1', hobbyId: 'h1', categoryId: null, name: 'Cross body', level: null, status: 'learning', notes: '', videoIds: [], createdAt: 1, updatedAt: 1 },
    ],
    paths: [],
    videos: [],
  })
}

beforeEach(async () => {
  await resetDb()
  await ensureSeeded()
  vi.mocked(saveFile).mockReset()
  vi.restoreAllMocks()
})

describe('BackupSection', () => {
  it('rejects a non-backup file and leaves data unchanged', async () => {
    const hobbyId = (await db.hobbies.toCollection().first())!.id
    await createMove({ hobbyId, name: 'Keep me' })
    const before = await db.moves.count()
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup({ applyAccept: false })
    await user.upload(screen.getByLabelText('Restore backup'), new File(['hello'], 'notes.txt', { type: 'text/plain' }))
    expect(await screen.findByText(NOT_BACKUP)).toBeInTheDocument()
    expect(await db.moves.count()).toBe(before)
  })

  it('shows the summary and replaces data only after Replace', async () => {
    const hobbyId = (await db.hobbies.toCollection().first())!.id
    await createMove({ hobbyId, name: 'Old move' })
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup()
    await user.upload(screen.getByLabelText('Restore backup'), zipFile({ 'data.json': backupJson() }))
    expect(await screen.findByRole('heading', { name: 'Restore backup?' })).toBeInTheDocument()
    expect(
      screen.getByText('Replace all hobbies, categories, moves and paths with: 1 hobbies, 1 moves, 0 paths. Videos: 0 added, 0 kept, 0 missing, 0 deleted.'),
    ).toBeInTheDocument()
    expect((await db.moves.toArray()).map((m) => m.name)).toEqual(['Old move'])
    await user.click(screen.getByRole('button', { name: 'Replace' }))
    expect(await screen.findByText('Backup restored')).toBeInTheDocument()
    expect((await db.moves.toArray()).map((m) => m.name)).toEqual(['Cross body'])
  })

  it('Cancel leaves data unchanged', async () => {
    const hobbyId = (await db.hobbies.toCollection().first())!.id
    await createMove({ hobbyId, name: 'Old move' })
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup()
    await user.upload(screen.getByLabelText('Restore backup'), zipFile({ 'data.json': backupJson() }))
    await screen.findByRole('heading', { name: 'Restore backup?' })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('heading', { name: 'Restore backup?' })).not.toBeInTheDocument()
    expect((await db.moves.toArray()).map((m) => m.name)).toEqual(['Old move'])
  })

  it('data-only backup marks exported only after saveFile resolves', async () => {
    let resolveSave!: () => void
    vi.mocked(saveFile).mockImplementation(() => new Promise<void>((r) => (resolveSave = r)))
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Back up data (no videos)' }))
    await user.click(await screen.findByRole('button', { name: 'Save backup file' }))
    expect(saveFile).toHaveBeenCalledTimes(1)
    expect(vi.mocked(saveFile).mock.calls[0][0]).toBeInstanceOf(File)
    expect(await getLastExportAt()).toBeUndefined()
    resolveSave()
    await waitFor(async () => expect(await getLastExportAt()).toBeTypeOf('number'))
    expect(await screen.findByText('Backup complete')).toBeInTheDocument()
  })

  it('AbortError keeps the button and does not mark exported', async () => {
    vi.mocked(saveFile).mockRejectedValue(new DOMException('cancelled', 'AbortError'))
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Back up data (no videos)' }))
    await user.click(await screen.findByRole('button', { name: 'Save backup file' }))
    expect(await screen.findByText('Not saved — tap Save again')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save backup file' })).toBeInTheDocument()
    expect(await getLastExportAt()).toBeUndefined()
  })

  it('marks a multi-part backup exported only after the last part, locking other actions meanwhile', async () => {
    vi.spyOn(exportMod, 'prepareFullExport').mockResolvedValue({
      total: 2,
      buildPart: async (i: number) => new File([`part${i}`], `part${i + 1}.zip`, { type: 'application/zip' }),
    })
    vi.mocked(saveFile).mockResolvedValue()
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Full backup with videos' }))
    await user.click(await screen.findByRole('button', { name: 'Save part 1 of 2' }))
    const part2 = await screen.findByRole('button', { name: 'Save part 2 of 2' })
    expect(await getLastExportAt()).toBeUndefined()
    expect(screen.getByLabelText('Restore backup')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Full backup with videos' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Back up data (no videos)' })).toBeDisabled()
    await user.click(part2)
    expect(await screen.findByText('Backup complete (2 parts)')).toBeInTheDocument()
    expect(await getLastExportAt()).toBeTypeOf('number')
    expect(screen.getByLabelText('Restore backup')).toBeEnabled()
  })

  it('disables both export buttons while a restore is waiting for confirmation', async () => {
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    const user = userEvent.setup()
    await user.upload(screen.getByLabelText('Restore backup'), zipFile({ 'data.json': backupJson() }))
    await screen.findByRole('heading', { name: 'Restore backup?' })
    expect(screen.getByRole('button', { name: 'Full backup with videos' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Back up data (no videos)' })).toBeDisabled()
  })

  it('orders sections Backup, Storage, Hobbies & categories', async () => {
    render(<SettingsPage />)
    await screen.findByText('Last backup: never')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Backup',
      'Storage',
      'Hobbies & categories',
    ])
  })

  it('reminds to back up when there has never been a backup', async () => {
    render(<SettingsPage />)
    expect(await screen.findByText("You haven't backed up yet")).toBeInTheDocument()
  })

  it('reminds to back up when the last backup is over 30 days old', async () => {
    await setMeta('lastExportAt', Date.now() - 31 * 86_400_000)
    render(<SettingsPage />)
    expect(await screen.findByText("It's been over 30 days — back up now")).toBeInTheDocument()
  })

  it('shows no reminder after a recent backup', async () => {
    await setMeta('lastExportAt', Date.now() - 86_400_000)
    render(<SettingsPage />)
    await screen.findByText(/^Last backup: /)
    expect(screen.queryByText("You haven't backed up yet")).not.toBeInTheDocument()
    expect(screen.queryByText("It's been over 30 days — back up now")).not.toBeInTheDocument()
  })
})
