import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { api } from '../api/client'
import type { Task, TaskUpdate } from '../api/types'
import { CommandPalette } from './CommandPalette'
import { TaskItem } from './TaskItem'
import { TaskView } from './TaskView'

const PAGE_SIZES = [10, 20, 50]
const PAGE_SIZE_KEY = 'task_page_size'
const VIEW_KEY = 'task_view'
const SORT_KEYS = { pending: 'task_sort_pending', done: 'task_sort_done' } as const

type Sort = 'created_at' | 'title'

const savedSort = (isDone: boolean): Sort =>
  localStorage.getItem(SORT_KEYS[isDone ? 'done' : 'pending']) === 'title' ? 'title' : 'created_at'

interface Section {
  tasks: Task[]
  total: number
  page: number // 1-based
  loading: boolean
}

type View = 'list' | 'grid'

const emptySection: Section = { tasks: [], total: 0, page: 1, loading: true }

// Плавный перенос карточек между секциями, где браузер умеет View Transitions.
function withViewTransition(update: () => Promise<unknown>) {
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<unknown>) => void }
  if (doc.startViewTransition !== undefined) {
    doc.startViewTransition(update)
  } else {
    void update()
  }
}

// Компактный список номеров страниц: все, если их <= 7,
// иначе крайние + окно вокруг текущей с многоточиями.
function pageNumbers(pages: number, current: number): (number | '…')[] {
  if (pages <= 7) {
    return Array.from({ length: pages }, (_, i) => i + 1)
  }
  const out: (number | '…')[] = [1]
  const lo = Math.max(2, current - 1)
  const hi = Math.min(pages - 1, current + 1)
  if (lo > 2) out.push('…')
  for (let p = lo; p <= hi; p++) out.push(p)
  if (hi < pages - 1) out.push('…')
  out.push(pages)
  return out
}

export function TaskBoard() {
  const [pending, setPending] = useState<Section>(emptySection)
  const [done, setDone] = useState<Section>(emptySection)
  const [pageSize, setPageSize] = useState(() => {
    const saved = Number(localStorage.getItem(PAGE_SIZE_KEY))
    return PAGE_SIZES.includes(saved) ? saved : 10
  })
  const [view, setView] = useState<View>(() =>
    localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list',
  )
  const [pendingSort, setPendingSort] = useState<Sort>(() => savedSort(false))
  const [doneSort, setDoneSort] = useState<Sort>(() => savedSort(true))
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [error, setError] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [dragOverSection, setDragOverSection] = useState<'pending' | 'done' | null>(null)
  const [viewTask, setViewTask] = useState<Task | null>(null)
  const [savedTaskId, setSavedTaskId] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const newTitleRef = useRef<HTMLInputElement>(null)
  const savedTimer = useRef<number | undefined>(undefined)

  // Отложенное удаление с возможностью отмены (undo).
  const [pendingDelete, setPendingDelete] = useState<{ task: Task; timer: number } | null>(null)
  const pendingDeleteRef = useRef<typeof pendingDelete>(null)
  pendingDeleteRef.current = pendingDelete

  const loadSection = useCallback(
    async (isDone: boolean, page: number, size: number, sortBy?: Sort): Promise<void> => {
      const set = isDone ? setDone : setPending
      try {
        const p = await api.listTasks({
          done: isDone,
          limit: size,
          offset: (page - 1) * size,
          sort: sortBy ?? savedSort(isDone),
        })
        if (page > 1 && p.tasks.length === 0) {
          // страница опустела (например, удалили последнюю задачу) — шаг назад
          return loadSection(isDone, page - 1, size, sortBy)
        }
        set({ tasks: p.tasks, total: p.total, page, loading: false })
      } catch {
        setError('Не удалось загрузить задачи')
        set((prev) => ({ ...prev, loading: false }))
      }
    },
    [],
  )

  useEffect(() => {
    void loadSection(false, 1, pageSize)
    void loadSection(true, 1, pageSize)
    // начальная загрузка; дальнейшие перезагрузки — точечные
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSection])

  // Счётчик невыполненных в заголовке вкладки.
  useEffect(() => {
    document.title = pending.total > 0 ? `(${pending.total}) Task Tracker` : 'Task Tracker'
    return () => {
      document.title = 'Task Tracker'
    }
  }, [pending.total])

  // Горячие клавиши: Cmd/Ctrl+K — палитра, N — новая задача, ? — справка.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((p) => !p)
        return
      }
      const target = e.target as HTMLElement | null
      if (target?.closest?.('input, textarea, select') != null) return
      if (e.key === 'n' || e.key === 'т') {
        e.preventDefault()
        newTitleRef.current?.focus()
      }
      if (e.key === '?') {
        setHelpOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const changeView = (v: View) => {
    setView(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  const changePageSize = (n: number) => {
    setPageSize(n)
    localStorage.setItem(PAGE_SIZE_KEY, String(n))
    void loadSection(false, 1, n)
    void loadSection(true, 1, n)
  }

  const changeSort = (isDone: boolean, s: Sort) => {
    ;(isDone ? setDoneSort : setPendingSort)(s)
    localStorage.setItem(SORT_KEYS[isDone ? 'done' : 'pending'], s)
    void loadSection(isDone, 1, pageSize, s)
  }

  const create = async (e: FormEvent) => {
    e.preventDefault()
    const title = newTitle.trim()
    if (title === '') return
    const description = newDescription.trim()
    setNewTitle('')
    setNewDescription('')
    try {
      await api.createTask(title, description)
      // новые задачи всегда сверху — показываем первую страницу
      void loadSection(false, 1, pageSize)
    } catch {
      setError('Не удалось создать задачу')
      setNewTitle(title)
      setNewDescription(description)
    }
  }

  const markSaved = (id: string) => {
    setSavedTaskId(id)
    window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => setSavedTaskId(null), 1600)
  }

  const update = async (id: string, upd: TaskUpdate) => {
    try {
      const saved = await api.updateTask(id, upd)
      if (upd.done !== undefined) {
        // задача сменила список — обновляем обе секции на их текущих страницах
        withViewTransition(() =>
          Promise.all([
            loadSection(false, pending.page, pageSize),
            loadSection(true, done.page, pageSize),
          ]),
        )
        return
      }
      setPending((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? saved : t)),
      }))
      markSaved(id)
    } catch {
      setError('Не удалось сохранить изменения')
    }
  }

  const commitDelete = useCallback(async (task: Task) => {
    try {
      await api.deleteTask(task.id)
    } catch {
      setError(`Не удалось удалить «${task.title}»`)
    }
  }, [])

  const remove = (id: string) => {
    const task = [...pending.tasks, ...done.tasks].find((t) => t.id === id)
    if (task === undefined) return

    // новое удаление немедленно коммитит предыдущее отложенное
    const prev = pendingDeleteRef.current
    if (prev !== null) {
      window.clearTimeout(prev.timer)
      void commitDelete(prev.task)
    }

    const set = task.done ? setDone : setPending
    set((p) => ({ ...p, tasks: p.tasks.filter((t) => t.id !== id), total: p.total - 1 }))

    const timer = window.setTimeout(() => {
      setPendingDelete(null)
      void commitDelete(task)
    }, 5000)
    setPendingDelete({ task, timer })
  }

  const undoDelete = () => {
    const pd = pendingDeleteRef.current
    if (pd === null) return
    window.clearTimeout(pd.timer)
    setPendingDelete(null)
    // DELETE так и не ушёл — сервер задачу не терял, просто перечитываем секцию
    const s = pd.task.done ? done : pending
    void loadSection(pd.task.done, s.page, pageSize)
  }

  const pager = (s: Section, isDone: boolean) => {
    const pages = Math.ceil(s.total / pageSize)
    if (pages <= 1) return null
    return (
      <nav className="pager" aria-label="Страницы">
        <button disabled={s.page === 1} onClick={() => loadSection(isDone, s.page - 1, pageSize)}>
          ‹
        </button>
        {pageNumbers(pages, s.page).map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="pager-ellipsis">
              …
            </span>
          ) : (
            <button
              key={p}
              className={p === s.page ? 'active' : ''}
              aria-current={p === s.page ? 'page' : undefined}
              onClick={() => loadSection(isDone, p, pageSize)}
            >
              {p}
            </button>
          ),
        )}
        <button
          disabled={s.page === pages}
          onClick={() => loadSection(isDone, s.page + 1, pageSize)}
        >
          ›
        </button>
      </nav>
    )
  }

  const listClass = view === 'grid' ? 'task-list task-list-grid' : 'task-list'

  const skeletons = (
    <ul className={listClass} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="task task-skeleton">
          <span className="sk sk-circle" />
          <div className="task-fields">
            <span className="sk sk-line" style={{ width: '55%' }} />
            <span className="sk sk-line" style={{ width: '80%' }} />
          </div>
        </li>
      ))}
    </ul>
  )

  const section = (label: string, s: Section, isDone: boolean) => {
    const key = isDone ? 'done' : 'pending'
    const onDrop = (e: DragEvent) => {
      e.preventDefault()
      setDragOverSection(null)
      const id = e.dataTransfer.getData('text/plain')
      const fromDone = e.dataTransfer.types.includes('application/x-from-done')
      if (id !== '' && fromDone !== isDone) {
        void update(id, { done: isDone })
      }
    }
    return (
      <section
        className={dragOverSection === key ? 'drag-over' : ''}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          if (dragOverSection !== key) setDragOverSection(key)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverSection(null)
        }}
        onDrop={onDrop}
      >
        <div className="section-head">
          <h2>
            {label} ({s.total})
          </h2>
          <label className="section-sort">
            <select
              value={isDone ? doneSort : pendingSort}
              onChange={(e) => changeSort(isDone, e.target.value as Sort)}
              aria-label={`Сортировка: ${label}`}
            >
              <option value="created_at">по дате</option>
              <option value="title">по алфавиту</option>
            </select>
          </label>
        </div>
        {s.loading ? (
          skeletons
        ) : (
          <>
            {!isDone && s.total === 0 && (
              <p className="empty">Пока пусто — добавьте первую задачу</p>
            )}
            {isDone && s.total === 0 && (
              <p className="drop-hint">Перетащите сюда, чтобы отметить выполненной</p>
            )}
            <ul className={listClass}>
              {s.tasks.map((t) => (
                <TaskItem
                  key={t.id}
                  task={t}
                  justSaved={savedTaskId === t.id}
                  onUpdate={update}
                  onDelete={remove}
                  onView={setViewTask}
                />
              ))}
            </ul>
            {pager(s, isDone)}
          </>
        )}
      </section>
    )
  }

  return (
    <main
      className="board"
      onDragStart={() => setDragActive(true)}
      onDragEnd={() => {
        setDragActive(false)
        setDragOverSection(null)
      }}
    >
      <form className="new-task" onSubmit={create}>
        <input
          ref={newTitleRef}
          className="new-task-title"
          placeholder="Что нужно сделать?"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <input
          className="new-task-description"
          placeholder="Описание (необязательно, поддерживается Markdown)"
          value={newDescription}
          onChange={(e) => setNewDescription(e.target.value)}
        />
        <div className="new-task-actions">
          <div className="board-controls">
            <div className="view-toggle" role="group" aria-label="Вид списка">
              <button
                type="button"
                className={view === 'list' ? 'active' : ''}
                onClick={() => changeView('list')}
                title="Списком"
              >
                ☰
              </button>
              <button
                type="button"
                className={view === 'grid' ? 'active' : ''}
                onClick={() => changeView('grid')}
                title="Блоками"
              >
                ▦
              </button>
            </div>
            <label className="page-size">
              <select
                value={pageSize}
                onChange={(e) => changePageSize(Number(e.target.value))}
                aria-label="Задач на странице"
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              на странице
            </label>
            <button
              type="button"
              className="btn btn-ghost hint-btn"
              onClick={() => setHelpOpen(true)}
              title="Горячие клавиши и Markdown (?)"
            >
              ?
            </button>
          </div>
          <button className="btn btn-primary" disabled={newTitle.trim() === ''}>
            Добавить задачу
          </button>
        </div>
      </form>

      {error !== '' && (
        <div className="error" onClick={() => setError('')}>
          {error} (нажмите, чтобы скрыть)
        </div>
      )}

      {viewTask !== null && <TaskView task={viewTask} onClose={() => setViewTask(null)} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      {paletteOpen && (
        <CommandPalette
          tasks={[...pending.tasks, ...done.tasks]}
          onSelect={(t) => {
            setPaletteOpen(false)
            setViewTask(t)
          }}
          onClose={() => setPaletteOpen(false)}
        />
      )}

      {section('Нужно сделать', pending, false)}
      {(done.total > 0 || dragActive || done.loading) && section('Сделано', done, true)}

      {pendingDelete !== null && (
        <div className="toast" role="status">
          <span>Задача «{pendingDelete.task.title}» удалена</span>
          <button onClick={undoDelete}>Отменить</button>
        </div>
      )}
    </main>
  )
}

function HelpModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} title="Закрыть (Esc)">
          ✕
        </button>
        <h3 className="modal-title">Подсказки</h3>
        <div className="help-grid">
          <div>
            <h4>Горячие клавиши</h4>
            <dl className="help-list">
              <div>
                <dt>
                  <kbd>N</kbd>
                </dt>
                <dd>новая задача</dd>
              </div>
              <div>
                <dt>
                  <kbd>⌘K</kbd>
                </dt>
                <dd>поиск по задачам</dd>
              </div>
              <div>
                <dt>
                  <kbd>Enter</kbd>
                </dt>
                <dd>сохранить заголовок</dd>
              </div>
              <div>
                <dt>
                  <kbd>Esc</kbd>
                </dt>
                <dd>закрыть окно</dd>
              </div>
              <div>
                <dt>
                  <kbd>?</kbd>
                </dt>
                <dd>эта справка</dd>
              </div>
            </dl>
          </div>
          <div>
            <h4>Markdown в описании</h4>
            <dl className="help-list">
              <div>
                <dt>
                  <code>**жирный**</code>
                </dt>
                <dd>
                  <b>жирный</b>
                </dd>
              </div>
              <div>
                <dt>
                  <code>- [ ] пункт</code>
                </dt>
                <dd>чек-лист</dd>
              </div>
              <div>
                <dt>
                  <code>`код`</code>
                </dt>
                <dd>
                  <code>код</code>
                </dd>
              </div>
              <div>
                <dt>
                  <code>```go</code>
                </dt>
                <dd>блок кода с подсветкой</dd>
              </div>
              <div>
                <dt>
                  <code>[текст](url)</code>
                </dt>
                <dd>ссылка</dd>
              </div>
            </dl>
          </div>
        </div>
        <p className="empty">
          Перетаскивайте карточки между списками мышью; на телефоне — свайп вправо (сменить
          статус) или влево (удалить).
        </p>
      </div>
    </div>
  )
}
