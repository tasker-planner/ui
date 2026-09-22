import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type TouchEvent,
} from 'react'
import type { Task, TaskUpdate } from '../api/types'
import { TaskMarkdown } from './TaskMarkdown'

interface Props {
  task: Task
  justSaved: boolean
  onUpdate: (id: string, upd: TaskUpdate) => void
  onDelete: (id: string) => void
  onView: (task: Task) => void
}

const SWIPE_THRESHOLD = 72

export function TaskItem({ task, justSaved, onUpdate, onDelete, onView }: Props) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [editingDescription, setEditingDescription] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [swipeDx, setSwipeDx] = useState(0)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (editingDescription) {
      descriptionRef.current?.focus()
    }
  }, [editingDescription])

  // Тянуть можно за любое место карточки, кроме интерактивных элементов —
  // иначе в полях ввода сломалось бы выделение текста.
  const handleDragStart = (e: DragEvent<HTMLLIElement>) => {
    if ((e.target as HTMLElement).closest('input, textarea, button, a')) {
      e.preventDefault()
      return
    }
    e.dataTransfer.setData('text/plain', task.id)
    e.dataTransfer.setData(task.done ? 'application/x-from-done' : 'application/x-from-pending', '1')
    e.dataTransfer.effectAllowed = 'move'
    setDragging(true)
  }

  // Свайпы для тач-устройств (HTML5 dnd там не работает):
  // вправо — сменить статус, влево — удалить (безопасно: удаление с undo).
  const onTouchStart = (e: TouchEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea, button, a')) return
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }

  const onTouchMove = (e: TouchEvent) => {
    if (touchStart.current === null) return
    const dx = e.touches[0].clientX - touchStart.current.x
    const dy = e.touches[0].clientY - touchStart.current.y
    if (Math.abs(dy) > Math.abs(dx)) return // вертикальный скролл — не мешаем
    setSwipeDx(dx)
  }

  const onTouchEnd = () => {
    touchStart.current = null
    if (swipeDx > SWIPE_THRESHOLD) {
      onUpdate(task.id, { done: !task.done })
    } else if (swipeDx < -SWIPE_THRESHOLD) {
      onDelete(task.id)
    }
    setSwipeDx(0)
  }

  const itemProps = {
    draggable: true,
    onDragStart: handleDragStart,
    onDragEnd: () => setDragging(false),
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    style: {
      viewTransitionName: 'task-' + task.id.replaceAll('-', ''),
      transform: swipeDx !== 0 ? `translateX(${swipeDx}px)` : undefined,
    } as CSSProperties,
  }

  const className = ['task', task.done ? 'task-done' : '', dragging ? 'dragging' : '']
    .filter(Boolean)
    .join(' ')

  const toggle = (
    <label className="task-check">
      <input
        type="checkbox"
        checked={task.done}
        onChange={(e) => onUpdate(task.id, { done: e.target.checked })}
        title={task.done ? 'Вернуть в работу' : 'Отметить выполненной'}
      />
      <span />
    </label>
  )

  const actions = (
    <span className="task-actions">
      <button className="task-delete" onClick={() => onDelete(task.id)} title="Удалить задачу">
        ✕
      </button>
      <button className="task-delete" onClick={() => onView(task)} title="Открыть целиком">
        ⤢
      </button>
      <span className="drag-hint" title="Перетащите в другой список">
        ⠿
      </span>
    </span>
  )

  const savedChip = justSaved && <span className="saved-chip">✓ сохранено</span>

  // Выполненная задача read-only: текст не редактируется и PATCH для него
  // не уходит — доступны только чекбокс (вернуть в работу) и удаление.
  if (task.done) {
    return (
      <li className={className} {...itemProps}>
        {toggle}
        <div className="task-fields">
          <span className="task-title-static">{task.title}</span>
          {task.description !== '' && (
            <div className="task-md task-md-done">
              <TaskMarkdown>{task.description}</TaskMarkdown>
            </div>
          )}
        </div>
        {actions}
      </li>
    )
  }

  const saveTitle = () => {
    const trimmed = title.trim()
    if (trimmed === '') {
      setTitle(task.title) // пустой заголовок запрещён контрактом — откат
      return
    }
    if (trimmed !== task.title) {
      onUpdate(task.id, { title: trimmed })
    }
  }

  const saveDescription = () => {
    setEditingDescription(false)
    if (description !== task.description) {
      onUpdate(task.id, { description })
    }
  }

  const startEditing = (e: MouseEvent) => {
    e.preventDefault()
    setEditingDescription(true)
  }

  // Интерактивный GFM-чекбокс: правим строку исходника с этим пунктом
  // и сохраняем тем же PATCH description.
  const toggleCheckbox = (line: number, checked: boolean) => {
    const lines = description.split('\n')
    const current = lines[line - 1]
    if (current === undefined) return
    const updated = checked
      ? current.replace(/\[[ ]\]/, '[x]')
      : current.replace(/\[[xX]\]/, '[ ]')
    if (updated === current) return
    lines[line - 1] = updated
    const next = lines.join('\n')
    setDescription(next)
    onUpdate(task.id, { description: next })
  }

  return (
    <li className={className} {...itemProps}>
      {toggle}
      <div className="task-fields">
        <input
          className="task-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur() // blur вызовет saveTitle
          }}
        />
        {editingDescription ? (
          <textarea
            ref={descriptionRef}
            className="task-description"
            placeholder="Заметка к задаче… (поддерживается Markdown)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={saveDescription}
            rows={Math.max(2, description.split('\n').length)}
          />
        ) : description === '' ? (
          <button className="task-md-placeholder" onClick={startEditing}>
            Добавить заметку…
          </button>
        ) : (
          <div className="task-md" onClick={startEditing} title="Нажмите, чтобы редактировать">
            <TaskMarkdown onToggleCheckbox={toggleCheckbox}>{description}</TaskMarkdown>
          </div>
        )}
        {savedChip}
      </div>
      {actions}
    </li>
  )
}
