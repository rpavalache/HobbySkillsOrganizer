import { Link } from 'react-router-dom'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { moveStep, removeStep } from '../../data/paths'
import { updateMove } from '../../data/moves'
import type { LearningPath, Move } from '../../data/types'
import { ChevronDown, ChevronUp, GripVertical, X } from 'lucide-react'
import { LevelBadge } from '../../components/LevelBadge'
import { StatusPill } from '../../components/StatusPill'

interface Props {
  path: LearningPath
  movesById: Map<string, Move>
  categoryNames: Map<string, string>
  nextIndex: number | null
  editing: boolean
}

function Marker({ move, isNext }: { move: Move; isNext: boolean }) {
  if (move.status === 'learned') {
    return (
      <span className="step__marker step__marker--learned" aria-label="Learned">
        ✓
      </span>
    )
  }
  if (isNext) {
    return (
      <span className="step__marker step__marker--next">
        <span aria-label="Next">▶</span>
      </span>
    )
  }
  return (
    <span className="step__marker" aria-label="Not yet">
      ○
    </span>
  )
}

interface StepProps {
  path: LearningPath
  move: Move
  index: number
  isNext: boolean
  category: string
  editing: boolean
}

function Step({ path, move, index, isNext, category, editing }: StepProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: move.id, disabled: !editing })
  const style = { transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined, transition }
  const last = path.steps.length - 1
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`step${isNext ? ' step--next' : ''}${isDragging ? ' step--dragging' : ''}`}
    >
      <Marker move={move} isNext={isNext} />
      <div className="step__body">
        {isNext && <span className="step__next-text">Next</span>}
        <Link className="step__name" to={`/moves/${move.id}`}>{move.name}</Link>
        <span className="step__meta">
          <span className="muted">{category}</span>
          <LevelBadge level={move.level} />
        </span>
      </div>
      <StatusPill status={move.status} onChange={(status) => void updateMove(move.id, { status })} />
      {editing && (
        <div className="step__edit">
          <button
            type="button"
            className="icon-btn"
            aria-label="Move up"
            disabled={index === 0}
            onClick={() => void moveStep(path.id, index, index - 1)}
          >
            <ChevronUp size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Move down"
            disabled={index === last}
            onClick={() => void moveStep(path.id, index, index + 1)}
          >
            <ChevronDown size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn drag-handle"
            aria-label="Drag to reorder"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
          >
            <GripVertical size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--danger"
            aria-label="Remove"
            onClick={() => void removeStep(path.id, move.id)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}

export function StepList({ path, movesById, categoryNames, nextIndex, editing }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = path.steps.filter((id) => movesById.has(id))

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return
    const from = path.steps.indexOf(String(e.active.id))
    const to = path.steps.indexOf(String(e.over.id))
    if (from >= 0 && to >= 0) void moveStep(path.id, from, to)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="step-list">
          {path.steps.map((id, i) => {
            const move = movesById.get(id)
            if (!move) return null
            return (
              <Step
                key={id}
                path={path}
                move={move}
                index={i}
                isNext={i === nextIndex}
                category={move.categoryId ? (categoryNames.get(move.categoryId) ?? 'Uncategorized') : 'Uncategorized'}
                editing={editing}
              />
            )
          })}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
