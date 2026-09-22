import { Suspense, lazy } from 'react'
import type { MarkdownRendererProps } from './MarkdownRenderer'

// Markdown-движок (react-markdown + GFM + подсветка кода) — самый тяжёлый
// кусок бандла, поэтому грузится отдельным чанком по требованию.
const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'))

export function TaskMarkdown(props: MarkdownRendererProps) {
  return (
    // пока чанк грузится, показываем сырой текст — без прыжков высоты
    <Suspense fallback={<span className="md-fallback">{props.children}</span>}>
      <MarkdownRenderer {...props} />
    </Suspense>
  )
}
