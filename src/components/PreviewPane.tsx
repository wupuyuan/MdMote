import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef
} from 'react'
import { marked } from 'marked'
import { useDebouncedValue } from '../hooks/useDebounce'

marked.setOptions({
  gfm: true,
  breaks: true
})

type MermaidModule = typeof import('mermaid')

// 延迟加载 mermaid（体积大），仅在文档包含图表时按需加载
let mermaidPromise: Promise<MermaidModule> | null = null
let mermaidReady: Promise<MermaidModule> | null = null

function loadMermaid(): Promise<MermaidModule> {
  mermaidReady ??= mermaidPromise ??= import('mermaid').then((mod) => {
    mod.default.initialize({
      startOnLoad: false,
      theme: 'dark',
      sequence: { useMaxWidth: true },
      themeVariables: {
        fontFamily: "IBM Plex Mono, Consolas, 'Courier New', monospace",
        background: '#0e0e0e',
        primaryColor: '#1f1f1f',
        primaryBorderColor: '#3a3a3a',
        secondaryColor: '#262626',
        secondaryBorderColor: '#3a3a3a',
        tertiaryColor: '#1a1a1a',
        tertiaryBorderColor: '#3a3a3a',
        primaryTextColor: '#e6edf3',
        textColor: '#e6edf3',
        lineColor: '#888888',
        mainBkg: '#1f1f1f',
        nodeBorder: '#3a3a3a',
        nodeTextColor: '#e6edf3',
        actorBkg: '#1f1f1f',
        actorBorder: '#3a3a3a',
        actorTextColor: '#e6edf3',
        actorLineColor: '#888888',
        signalColor: '#aaaaaa',
        signalTextColor: '#e6edf3',
        sequenceNumberColor: '#888888',
        noteBkgColor: '#2a2a2a',
        noteBorderColor: '#555555',
        noteTextColor: '#e6edf3',
        activationBkgColor: '#333333',
        activationBorderColor: '#555555',
        labelBoxBkgColor: '#1a1a1a',
        labelBoxBorderColor: '#555555',
        labelTextColor: '#e6edf3',
        loopTextColor: '#888888'
      }
    })
    return mod
  })
  return mermaidReady
}

let mermaidId = 0

const MERMAID_SELECTOR = 'pre code.language-mermaid'

function renderMermaidBlocks(container: HTMLElement): () => void {
  let cancelled = false
  const blocks = Array.from(container.querySelectorAll<HTMLElement>(MERMAID_SELECTOR))
  for (const code of blocks) {
    const pre = code.closest('pre')
    if (!pre) continue
    const text = code.textContent ?? ''
    const holder = document.createElement('div')
    holder.className = 'mermaid'
    pre.replaceWith(holder)
    void loadMermaid()
      .then(({ default: mermaid }) =>
        mermaid.render(`mdmote-mermaid-${++mermaidId}`, text)
      )
      .then(({ svg }) => {
        if (cancelled) return
        holder.innerHTML = svg
      })
      .catch((err: unknown) => {
        if (cancelled) return
        holder.className = 'mermaid-error'
        holder.textContent =
          err instanceof Error ? `[Mermaid 渲染失败] ${err.message}` : String(err)
      })
  }
  return () => {
    cancelled = true
  }
}

export interface PreviewHandle {
  scrollToHeading: (text: string) => boolean
}

interface PreviewPaneProps {
  content: string
}

const headingSelector = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].join(', ')

function findHeadingByText(container: HTMLElement, text: string): HTMLElement | null {
  const norm = text.trim().toLowerCase()
  const headings = container.querySelectorAll(headingSelector)
  for (const h of headings) {
    if ((h.textContent || '').trim().toLowerCase() === norm) {
      return h as HTMLElement
    }
  }
  return null
}

const PreviewPane = forwardRef<PreviewHandle, PreviewPaneProps>(
  function PreviewPane({ content }, ref) {
    const debounced = useDebouncedValue(content, 250)

    const html = useMemo(() => {
      try {
        return marked.parse(debounced || '') as string
      } catch {
        return ''
      }
    }, [debounced])

    const containerRef = useRef<HTMLDivElement>(null)
    const focusTimer = useRef<number | undefined>(undefined)

    useEffect(() => {
      const container = containerRef.current
      if (!container) return
      const cancel = renderMermaidBlocks(container)
      return cancel
    }, [debounced])

    const scrollToHeading = useCallback((text: string) => {
      const container = containerRef.current
      if (!container) return false
      const target = findHeadingByText(container, text)
      if (!target) return false
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      window.clearTimeout(focusTimer.current)
      target.classList.add('heading-focus')
      focusTimer.current = window.setTimeout(
        () => target.classList.remove('heading-focus'),
        1500
      )
      return true
    }, [])

    useImperativeHandle(
      ref,
      () => ({ scrollToHeading }),
      [scrollToHeading]
    )

    return (
      <section className="preview-pane">
        <div className="pane-header">预览</div>
        <div
          ref={containerRef}
          className="markdown-body"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </section>
    )
  }
)

export default PreviewPane