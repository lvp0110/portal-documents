import { useEffect, useRef, useState } from 'react'
import { getDocument } from '../lib/pdfjs'

type LoadedPdf = Awaited<ReturnType<typeof getDocument>['promise']>

const PREVIEW_DPR = 1.5
const RESIZE_DEBOUNCE_MS = 120
const VISIBLE_ROOT_MARGIN = '240px 0px'

function previewError(error: unknown): string {
  if (error instanceof Error && error.name === 'RenderingCancelledException') return ''
  if (error instanceof Error && error.name === 'PasswordException') {
    return 'PDF защищён паролем и не может быть показан.'
  }
  if (error instanceof Error && error.name === 'InvalidPDFException') {
    return 'Файл не похож на корректный PDF.'
  }
  return 'Не удалось открыть документ.'
}

function PdfPage({
  pdf,
  index,
  width,
  scrollRoot,
}: {
  pdf: LoadedPdf
  index: number
  width: number
  scrollRoot: Element | null
}) {
  const slotRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(index === 0)
  const [slotHeight, setSlotHeight] = useState<number | null>(null)

  useEffect(() => {
    const slot = slotRef.current
    if (!slot) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setVisible(entry.isIntersecting)
      },
      { root: scrollRoot, rootMargin: VISIBLE_ROOT_MARGIN, threshold: 0.01 },
    )
    observer.observe(slot)
    return () => observer.disconnect()
  }, [scrollRoot])

  useEffect(() => {
    if (!visible || width < 40) return
    let cancelled = false
    let task: { promise: Promise<unknown>; cancel: () => void } | null = null

    void (async () => {
      try {
        const canvas = canvasRef.current
        if (!canvas) return
        const page = await pdf.getPage(index + 1)
        if (cancelled) {
          page.cleanup()
          return
        }
        const ratio = Math.min(window.devicePixelRatio || 1, PREVIEW_DPR)
        const base = page.getViewport({ scale: 1 })
        const fit = width / base.width
        const cssHeight = Math.floor(base.height * fit)
        setSlotHeight(cssHeight)
        const viewport = page.getViewport({ scale: fit * ratio })
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)
        const context = canvas.getContext('2d', { alpha: false })
        if (!context) {
          page.cleanup()
          return
        }
        task = page.render({ canvas, canvasContext: context, viewport })
        await task.promise
        page.cleanup()
      } catch (renderError) {
        if (cancelled) return
        if (previewError(renderError)) {
          // Keep the slot; parent surfaces document-level failures.
        }
      }
    })()

    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [visible, width, pdf, index])

  return (
    <div
      className="pdf-page"
      ref={slotRef}
      style={slotHeight ? { minHeight: slotHeight } : undefined}
    >
      <canvas
        ref={canvasRef}
        aria-label={`Страница ${index + 1}`}
      />
    </div>
  )
}

export function OriginalPdfView({ url }: { url: string }) {
  const frameRef = useRef<HTMLDivElement>(null)
  const pdfRef = useRef<LoadedPdf | null>(null)
  const [pdf, setPdf] = useState<LoadedPdf | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [width, setWidth] = useState(0)
  const [scrollRoot, setScrollRoot] = useState<Element | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    setScrollRoot(frame.closest('.viewer'))
    let timer = 0
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width ?? 0)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        setWidth((current) => (current === next ? current : next))
      }, RESIZE_DEBOUNCE_MS)
    })
    observer.observe(frame)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    let loadingTask: ReturnType<typeof getDocument> | null = null
    setPdf(null)
    setPageCount(0)
    setError(null)

    void (async () => {
      try {
        loadingTask = getDocument({
          url,
          disableAutoFetch: false,
          disableStream: false,
        })
        const next = await loadingTask.promise
        if (cancelled) {
          await next.destroy()
          return
        }
        pdfRef.current = next
        setPdf(next)
        setPageCount(next.numPages)
      } catch (loadError) {
        if (!cancelled) setError(previewError(loadError))
      }
    })()

    return () => {
      cancelled = true
      void loadingTask?.destroy()
      const current = pdfRef.current
      pdfRef.current = null
      void current?.destroy()
    }
  }, [url])

  return (
    <div className="pdf-frame" ref={frameRef}>
      {error && <p className="pdf-status">{error}</p>}
      {!error && pageCount === 0 && <p className="pdf-status">Открываем оригинал…</p>}
      <div className="pdf-pages">
        {pdf && Array.from({ length: pageCount }, (_, index) => (
          <PdfPage
            key={index}
            pdf={pdf}
            index={index}
            width={width}
            scrollRoot={scrollRoot}
          />
        ))}
      </div>
    </div>
  )
}
