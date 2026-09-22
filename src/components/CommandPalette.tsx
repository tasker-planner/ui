import { useEffect, useMemo, useRef, useState } from 'react'
import type { Task } from '../api/types'

interface Props {
  tasks: Task[]
  onSelect: (task: Task) => void
  onClose: () => void
}

// Ищет только среди задач, загруженных на текущие страницы, —
// честный полнотекстовый поиск потребовал бы поддержки на сервере.
export function CommandPalette({ tasks, onSelect, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const source = q === '' ? tasks : tasks.filter(
      (t) => t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
    )
    return source.slice(0, 8)
  }, [tasks, query])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, matches.length - 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    }
    if (e.key === 'Enter' && matches[active] !== undefined) {
      onSelect(matches[active])
    }
  }

  return (
    <div className="modal-backdrop palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <input
          ref={inputRef}
          className="palette-input"
          placeholder="Поиск по задачам…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
        />
        <ul className="palette-list">
          {matches.map((t, i) => (
            <li key={t.id}>
              <button
                className={i === active ? 'palette-item active' : 'palette-item'}
                onMouseEnter={() => setActive(i)}
                onClick={() => onSelect(t)}
              >
                <span className={t.done ? 'palette-title palette-done' : 'palette-title'}>
                  {t.title}
                </span>
                <span className="palette-status">{t.done ? 'выполнена' : 'в работе'}</span>
              </button>
            </li>
          ))}
          {matches.length === 0 && <li className="palette-empty">Ничего не найдено</li>}
        </ul>
        <div className="palette-foot">↑↓ — выбор · Enter — открыть · поиск по загруженным страницам</div>
      </div>
    </div>
  )
}
