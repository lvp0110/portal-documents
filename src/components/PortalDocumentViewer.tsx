import { formatDate } from '../lib/format'
import { fieldChipLabels, isConstructionsField } from '../lib/portalFields'
import { resolvePortalUrl } from '../api/portalApi'
import type { PortalCatalogItem, PortalDocumentDetail, PortalDocumentSummary, PortalFile, PortalQuery } from '../portalTypes'
import { OriginalPdfView } from './OriginalPdfView'

type PortalDocumentViewerProps = {
  summary: PortalDocumentSummary | null
  detail: PortalDocumentDetail | null
  filters: PortalQuery
  loading: boolean
  error: string | null
  status: number | null
}

function isPdf(file: PortalFile): boolean {
  return file.mimeType === 'application/pdf' || file.filename.toLowerCase().endsWith('.pdf')
}

function fileExtension(file: PortalFile): string {
  const match = /\.([^.]+)$/.exec(file.filename.trim())
  if (match) return `.${match[1].toLowerCase()}`
  const subtype = file.mimeType.split('/')[1]?.split(';')[0]?.trim()
  return subtype ? `.${subtype.toLowerCase()}` : '.file'
}

function CatalogChips({ items, selectedId }: { items: PortalCatalogItem[]; selectedId: number | null }) {
  if (items.length === 0) return null
  return items.map((item) => (
    <span className={item.id === selectedId ? 'chip chip-type' : 'chip'} key={item.id}>{item.name}</span>
  ))
}

export function PortalDocumentViewer({
  summary,
  detail,
  filters,
  loading,
  error,
  status,
}: PortalDocumentViewerProps) {
  const document = detail ?? summary
  // Prefer summary files so PDF starts before the deferred detail card arrives.
  const files = detail?.files?.length ? detail.files : (summary?.files ?? [])
  const pdf = (summary?.files.find(isPdf) ?? files.find(isPdf)) ?? null
  const unavailable = status === 404

  if (!summary) {
    return (
      <section className="viewer viewer-empty">
        <div>
          <h2>Выберите документ</h2>
          <p>Файл откроется здесь. Скачивание заберёт тот же файл с портала.</p>
        </div>
      </section>
    )
  }

  if (unavailable) {
    return (
      <section className="viewer viewer-empty">
        <div>
          <h2>Документ больше недоступен</h2>
          <p>{error ?? 'Его нет в публичном портале.'}</p>
        </div>
      </section>
    )
  }

  const constructions = (detail?.fields ?? [])
    .filter(isConstructionsField)
    .flatMap(fieldChipLabels)

  return (
    <section className="viewer" aria-label="Просмотр документа">
      <header className="viewer-bar">
        <h3>{document?.title ?? summary.title}</h3>
        {files.length > 0 && (
          <div className="viewer-actions">
            {files.map((file) => (
              <a
                key={file.id}
                className="button button-primary"
                href={resolvePortalUrl(file.downloadUrl)}
                title={file.filename}
                data-testid="portal-download"
              >
                {fileExtension(file)}
              </a>
            ))}
          </div>
        )}
      </header>
      <div className="chip-row">
        <span className={filters.docType === (document ?? summary).documentType.code ? 'chip chip-type' : 'chip'}>
          {(document ?? summary).documentType.name}
        </span>
        {detail && (
          <>
            <CatalogChips items={detail.catalog.globalCategories} selectedId={filters.globalCategoryId} />
            <CatalogChips items={detail.catalog.brands} selectedId={filters.brandId} />
            <CatalogChips items={detail.catalog.models} selectedId={filters.modelId} />
            <CatalogChips items={detail.catalog.materials} selectedId={filters.materialId} />
            {constructions.map((label, index) => (
              <span className="chip" key={`${label}-${index}`}>{label}</span>
            ))}
          </>
        )}
        {(document ?? summary).verifiedAt && (
          <span className="chip">Проверен {formatDate((document ?? summary).verifiedAt ?? '')}</span>
        )}
      </div>
      {loading && !detail && !pdf && <p className="pdf-status">Открываем карточку…</p>}
      {error && <p className="pdf-status">{error}</p>}
      {pdf && (
        <OriginalPdfView key={pdf.id} url={resolvePortalUrl(pdf.viewUrl)} />
      )}
      {!pdf && files.length > 0 && (
        <p className="pdf-status">PDF для просмотра нет. Файл можно скачать кнопкой выше.</p>
      )}
      {!pdf && files.length === 0 && !loading && (
        <p className="pdf-status">У документа нет файла для просмотра.</p>
      )}
    </section>
  )
}
