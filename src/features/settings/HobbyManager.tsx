import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import {
  addCategory,
  addHobby,
  deleteCategory,
  deleteHobby,
  renameCategory,
  renameHobby,
  reorderCategories,
  reorderHobbies,
} from '../../data/hobbies'
import { ChevronDown, ChevronUp, Layers, Trash2 } from 'lucide-react'
import { HobbyAvatar } from '../../components/HobbyAvatar'

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function NameEditor({
  name,
  label,
  onSave,
  onError,
}: {
  name: string
  label: string
  onSave: (name: string) => Promise<void>
  onError: (message: string) => void
}) {
  const [value, setValue] = useState(name)
  const [prev, setPrev] = useState(name)
  if (prev !== name) {
    setPrev(name)
    setValue(name)
  }

  async function commit() {
    const clean = value.trim()
    if (!clean || clean === name) {
      setValue(name)
      return
    }
    try {
      await onSave(clean)
    } catch (err) {
      setValue(name)
      onError(messageOf(err))
    }
  }

  return (
    <input
      type="text"
      className="input input--inline"
      aria-label={label}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => void commit()}
    />
  )
}

function AddRow({
  label,
  onAdd,
  onError,
}: {
  label: string
  onAdd: (name: string) => Promise<unknown>
  onError: (message: string) => void
}) {
  const [value, setValue] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!value.trim()) return
    try {
      await onAdd(value)
      setValue('')
    } catch (err) {
      onError(messageOf(err))
    }
  }

  return (
    <form className="settings-add" onSubmit={(e) => void submit(e)}>
      <input
        type="text"
        className="input"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn">
        Add
      </button>
    </form>
  )
}

function OrderButtons({
  what,
  index,
  count,
  onMove,
}: {
  what: string
  index: number
  count: number
  onMove: (delta: -1 | 1) => void
}) {
  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Move up ${what}`}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      >
        <ChevronUp size={18} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Move down ${what}`}
        disabled={index === count - 1}
        onClick={() => onMove(1)}
      >
        <ChevronDown size={18} aria-hidden="true" />
      </button>
    </>
  )
}

function reordered(ids: string[], index: number, delta: -1 | 1): string[] {
  const next = [...ids]
  const [item] = next.splice(index, 1)
  next.splice(index + delta, 0, item)
  return next
}

export function HobbyManager() {
  const [error, setError] = useState('')
  const data = useLiveQuery(async () => {
    const [hobbies, categories] = await Promise.all([
      db.hobbies.orderBy('order').toArray(),
      db.categories.toArray(),
    ])
    return { hobbies, categories }
  }, [])

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
    } catch (err) {
      setError(messageOf(err))
    }
  }

  async function removeHobby(id: string, name: string) {
    const [moveIds, paths] = await Promise.all([
      db.moves.where({ hobbyId: id }).primaryKeys(),
      db.paths.where({ hobbyId: id }).count(),
    ])
    const videos = await db.videos.where('moveId').anyOf(moveIds).count()
    const ok = window.confirm(
      `Delete ${name} with ${moveIds.length} moves, ${paths} paths and ${videos} videos? This can't be undone.`,
    )
    if (ok) await run(() => deleteHobby(id))
  }

  async function removeCategory(id: string) {
    if (window.confirm('Its moves will become Uncategorized.')) {
      await run(() => deleteCategory(id))
    }
  }

  return (
    <section className="settings-section card">
      <div className="settings-section__head">
        <span className="settings-section__icon" aria-hidden="true">
          <Layers size={20} />
        </span>
        <h2>Hobbies &amp; categories</h2>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      {!data ? (
        <p className="loading">Loading…</p>
      ) : (
        <>
          <ul className="settings-list">
            {data.hobbies.map((hobby, hi) => {
              const cats = data.categories
                .filter((c) => c.hobbyId === hobby.id)
                .sort((a, b) => a.order - b.order)
              return (
                <li key={hobby.id} className="settings-hobby">
                  <div className="settings-row settings-row--hobby">
                    <HobbyAvatar name={hobby.name} order={hobby.order} size="sm" />
                    <NameEditor
                      name={hobby.name}
                      label={`Hobby name ${hobby.name}`}
                      onSave={(n) => renameHobby(hobby.id, n)}
                      onError={setError}
                    />
                    <OrderButtons
                      what={hobby.name}
                      index={hi}
                      count={data.hobbies.length}
                      onMove={(d) =>
                        void run(() =>
                          reorderHobbies(reordered(data.hobbies.map((h) => h.id), hi, d)),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      aria-label={`Delete hobby ${hobby.name}`}
                      onClick={() => void removeHobby(hobby.id, hobby.name)}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <ul className="settings-list settings-list--nested">
                    {cats.map((cat, ci) => (
                      <li key={cat.id} className="settings-row">
                        <NameEditor
                          name={cat.name}
                          label={`Category name ${cat.name}`}
                          onSave={(n) => renameCategory(cat.id, n)}
                          onError={setError}
                        />
                        <OrderButtons
                          what={cat.name}
                          index={ci}
                          count={cats.length}
                          onMove={(d) =>
                            void run(() =>
                              reorderCategories(hobby.id, reordered(cats.map((c) => c.id), ci, d)),
                            )
                          }
                        />
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          aria-label={`Delete category ${cat.name}`}
                          onClick={() => void removeCategory(cat.id)}
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <AddRow
                    label={`New category in ${hobby.name}`}
                    onAdd={(n) => addCategory(hobby.id, n)}
                    onError={setError}
                  />
                </li>
              )
            })}
          </ul>
          <AddRow label="New hobby" onAdd={addHobby} onError={setError} />
        </>
      )}
    </section>
  )
}
