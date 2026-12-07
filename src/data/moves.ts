import { db } from './db'
import { setMeta } from './meta'
import { requireName } from './validate'
import type { Level, Move, Status } from './types'

export interface NewMoveInput {
  hobbyId: string
  name: string
  categoryId?: string | null
  level?: Level | null
  status?: Status
  notes?: string
}

export async function createMove(input: NewMoveInput): Promise<Move> {
  const now = Date.now()
  const move: Move = {
    id: crypto.randomUUID(),
    hobbyId: input.hobbyId,
    categoryId: input.categoryId ?? null,
    name: requireName(input.name),
    level: input.level ?? null,
    status: input.status ?? 'learning',
    notes: input.notes ?? '',
    videoIds: [],
    createdAt: now,
    updatedAt: now,
  }
  await db.moves.add(move)
  await setMeta('lastHobbyId', input.hobbyId)
  return move
}

export type MovePatch = Partial<
  Pick<Move, 'hobbyId' | 'categoryId' | 'name' | 'level' | 'status' | 'notes'>
>

export async function updateMove(id: string, patch: MovePatch): Promise<void> {
  const changes: Partial<Move> = { ...patch, updatedAt: Date.now() }
  if (patch.name !== undefined) changes.name = requireName(patch.name)
  await db.transaction('rw', db.moves, async () => {
    if (patch.hobbyId !== undefined && !('categoryId' in patch)) {
      const current = await db.moves.get(id)
      if (current && current.hobbyId !== patch.hobbyId) changes.categoryId = null
    }
    await db.moves.update(id, changes)
  })
}

export async function deleteMove(id: string): Promise<void> {
  await db.transaction('rw', [db.moves, db.videos, db.paths], async () => {
    await db.videos.where({ moveId: id }).delete()
    const now = Date.now()
    await db.paths
      .filter((p) => p.steps.includes(id))
      .modify((p) => {
        p.steps = p.steps.filter((s) => s !== id)
        p.updatedAt = now
      })
    await db.moves.delete(id)
  })
}

const NEXT_STATUS: Record<Status, Status> = {
  to_learn: 'learning',
  learning: 'learned',
  learned: 'to_learn',
}

export function nextStatus(s: Status): Status {
  return NEXT_STATUS[s]
}
