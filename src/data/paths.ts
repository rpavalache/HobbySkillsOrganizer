import { db } from './db'
import { createMove } from './moves'
import { requireName } from './validate'
import type { Level, LearningPath, Move } from './types'

export async function createPath(
  hobbyId: string,
  name: string,
  description = '',
): Promise<LearningPath> {
  const now = Date.now()
  const path: LearningPath = {
    id: crypto.randomUUID(),
    hobbyId,
    name: requireName(name),
    description,
    steps: [],
    createdAt: now,
    updatedAt: now,
  }
  await db.paths.add(path)
  return path
}

export async function updatePath(
  id: string,
  patch: { name?: string; description?: string },
): Promise<void> {
  const changes: Partial<LearningPath> = { ...patch, updatedAt: Date.now() }
  if (patch.name !== undefined) changes.name = requireName(patch.name)
  await db.paths.update(id, changes)
}

export async function deletePath(id: string): Promise<void> {
  await db.paths.delete(id)
}

async function mutateSteps(pathId: string, fn: (steps: string[]) => string[]): Promise<void> {
  await db.paths.where({ id: pathId }).modify((p) => {
    p.steps = fn(p.steps)
    p.updatedAt = Date.now()
  })
}

export async function addStep(pathId: string, moveId: string): Promise<void> {
  await db.transaction('rw', db.paths, async () => {
    const path = await db.paths.get(pathId)
    if (!path || path.steps.includes(moveId)) return
    await mutateSteps(pathId, (steps) => [...steps, moveId])
  })
}

export async function addNewMoveStep(
  pathId: string,
  input: { name: string; level: Level | null; categoryId?: string | null },
): Promise<Move> {
  const path = await db.paths.get(pathId)
  if (!path) throw new Error('Path not found')
  const move = await createMove({ ...input, hobbyId: path.hobbyId, status: 'to_learn' })
  await addStep(pathId, move.id)
  return move
}

export async function removeStep(pathId: string, moveId: string): Promise<void> {
  await mutateSteps(pathId, (steps) => steps.filter((s) => s !== moveId))
}

export async function moveStep(pathId: string, fromIndex: number, toIndex: number): Promise<void> {
  await db.transaction('rw', db.paths, async () => {
    const path = await db.paths.get(pathId)
    if (!path) return
    const last = path.steps.length - 1
    if (fromIndex < 0 || fromIndex > last || toIndex < 0 || toIndex > last) return
    await mutateSteps(pathId, (steps) => {
      const next = [...steps]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return next
    })
  })
}
