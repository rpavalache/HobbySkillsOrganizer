import { STATUS_LABEL, type Status } from '../data/types'
import { nextStatus } from '../data/moves'

interface Props {
  status: Status
  onChange?: (next: Status) => void
}

export function StatusPill({ status, onChange }: Props) {
  const cls = `status-pill status-pill--${status}`
  if (!onChange) return <span className={cls}>{STATUS_LABEL[status]}</span>
  return (
    <button type="button" className={cls} onClick={() => onChange(nextStatus(status))}>
      {STATUS_LABEL[status]}
    </button>
  )
}
