import { useEffect } from 'react'
import type { Task } from '../api/types'
import { TaskMarkdown } from './TaskMarkdown'

interface Props {
  task: Task
  onClose: () => void
}

const absolute = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

const rtf = new Intl.RelativeTimeFormat('ru-RU', { numeric: 'auto' })

function relative(iso: string): string {
  const diffSec = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diffSec)
  if (abs < 60) return rtf.format(Math.round(diffSec), 'second')
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), 'day')
  return absolute(iso)
}

export function TaskView({ task, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} title="Закрыть (Esc)">
          ✕
        </button>
        <h3 className={task.done ? 'modal-title modal-title-done' : 'modal-title'}>{task.title}</h3>
        <p className="modal-meta">
          <span className={task.done ? 'status-chip status-chip-done' : 'status-chip'}>
            {task.done ? 'выполнена' : 'в работе'}
          </span>{' '}
          · <span title={absolute(task.created_at)}>создана {relative(task.created_at)}</span>
          {task.completed_at !== null && (
            <>
              {' '}
              · <span title={absolute(task.completed_at)}>выполнена {relative(task.completed_at)}</span>
            </>
          )}
        </p>
        {task.description !== '' ? (
          <div className="task-md modal-md">
            <TaskMarkdown>{task.description}</TaskMarkdown>
          </div>
        ) : (
          <p className="empty">Без описания</p>
        )}
      </div>
    </div>
  )
}
