import { createContext, useContext } from 'react'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'

// У сгенерированных GFM-ом <input> нет позиции в исходнике, а у их <li> — есть.
// Пробрасываем номер строки li -> input через контекст.
const LineContext = createContext<number | undefined>(undefined)

export interface MarkdownRendererProps {
  children: string
  onToggleCheckbox?: (line: number, checked: boolean) => void
}

export default function MarkdownRenderer({ children, onToggleCheckbox }: MarkdownRendererProps) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight]}
      components={{
        a: (props) => (
          <a {...props} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} />
        ),
        li: ({ node, ...props }) => (
          <LineContext.Provider value={node?.position?.start.line}>
            <li {...props} />
          </LineContext.Provider>
        ),
        input: function TaskCheckbox({ node: _node, ...props }) {
          const line = useContext(LineContext)
          if (props.type !== 'checkbox') {
            return <input {...props} />
          }
          if (onToggleCheckbox === undefined || line === undefined) {
            return <input {...props} disabled />
          }
          return (
            <input
              {...props}
              disabled={false}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onToggleCheckbox(line, e.target.checked)}
            />
          )
        },
      }}
    >
      {children}
    </Markdown>
  )
}
