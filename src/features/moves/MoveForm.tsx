import { useEffect, useState } from 'react'
import { db } from '../../data/db'
import { LEVELS, LEVEL_LABEL, STATUSES, STATUS_LABEL } from '../../data/types'
import type { Category, Hobby, Level, Status } from '../../data/types'

export interface MoveFormValues {
  name: string
  hobbyId: string
  categoryId: string | null
  level: Level | null
  status: Status
  notes: string
}

interface Props {
  values: MoveFormValues
  hobbies: Hobby[]
  onChange: (patch: Partial<MoveFormValues>) => void
  onNameBlur?: () => void
  autoFocusName?: boolean
}

export function MoveForm({ values, hobbies, onChange, onNameBlur, autoFocusName }: Props) {
  const [categories, setCategories] = useState<Category[]>([])

  useEffect(() => {
    let cancelled = false
    if (!values.hobbyId) return
    db.categories
      .where({ hobbyId: values.hobbyId })
      .sortBy('order')
      .then((c) => !cancelled && setCategories(c))
    return () => {
      cancelled = true
    }
  }, [values.hobbyId])

  return (
    <div className="move-form">
      <label className="field">
        <span>Name</span>
        <input
          type="text"
          required
          autoFocus={autoFocusName}
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onBlur={onNameBlur}
        />
      </label>
      <label className="field">
        <span>Hobby</span>
        <select
          value={values.hobbyId}
          onChange={(e) => onChange({ hobbyId: e.target.value, categoryId: null })}
        >
          {hobbies.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Category</span>
        <select
          value={values.categoryId ?? ''}
          onChange={(e) => onChange({ categoryId: e.target.value || null })}
        >
          <option value="">Uncategorized</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Level</span>
        <select
          value={values.level ?? ''}
          onChange={(e) => onChange({ level: (e.target.value || null) as Level | null })}
        >
          <option value="">None</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABEL[l]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Status</span>
        <select value={values.status} onChange={(e) => onChange({ status: e.target.value as Status })}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Notes</span>
        <textarea rows={4} value={values.notes} onChange={(e) => onChange({ notes: e.target.value })} />
      </label>
    </div>
  )
}
