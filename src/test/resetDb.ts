import { db } from '../data/db'

// Clear every table without closing the connection: closing while a page
// still has a read in flight raises an unhandled DatabaseClosedError.
export async function resetDb(): Promise<void> {
  await db.open()
  await db.transaction('rw', db.tables, () => Promise.all(db.tables.map((t) => t.clear())))
}
