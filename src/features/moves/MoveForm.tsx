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

interface SegmentOption<T extends string> {
  value: T
  label: string
}

/** A row of tap-friendly radio buttons; faster than a dropdown on a phone. */
function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string
  name: string
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="segmented-field">
      <legend>{legend}</legend>
      <div className="segmented">
        {options.map((o) => (
          <label key={o.value} className={`segmented__option segmented__option--${o.value || 'none'}`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const LEVEL_OPTIONS: SegmentOption<Level | ''>[] = [
  { value: '', label: 'None' },
  ...LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] })),
]
const STATUS_OPTIONS: SegmentOption<Status>[] = STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))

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
      <div className="form-card card">
        <label className="field">
          <span>Name</span>
          <input
            type="text"
            required
            autoFocus={autoFocusName}
            placeholder="e.g. Cross body lead"
            value={values.name}
            onChange={(e) => onChange({ name: e.target.value })}
            onBlur={onNameBlur}
          />
        </label>
        <div className="form-row">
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
        </div>
      </div>

      <div className="form-card card">
        <Segmented
          legend="Level"
          name="level"
          options={LEVEL_OPTIONS}
          value={values.level ?? ''}
          onChange={(v) => onChange({ level: v || null })}
        />
        <Segmented
          legend="Status"
          name="status"
          options={STATUS_OPTIONS}
          value={values.status}
          onChange={(v) => onChange({ status: v })}
        />
      </div>

      <div className="form-card card">
        <label className="field">
          <span>Notes</span>
          <textarea
            rows={4}
            placeholder="Counts, cues, what to watch for…"
            value={values.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </label>
      </div>
    </div>
  )
}
