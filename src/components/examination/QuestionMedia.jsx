import { useState } from 'react';
import { BookOpen, ExternalLink, Maximize2, ZoomIn, AlertCircle } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { normalizeImageUrl, parseGoogleDocUrl } from '@/utils/mediaUrls';

function safeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function ReferenceModal({ open, url, title = 'Reference Document', onClose }) {
  const safeUrl = safeHttpUrl(url);
  if (!open || !safeUrl) return null;

  const gdoc = parseGoogleDocUrl(safeUrl);
  const embedUrl = gdoc?.embedUrl || safeUrl;

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-5xl">
      <div className="space-y-3">
        
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <iframe
            src={embedUrl}
            title={title}
            className="h-[72vh] w-full border-0 bg-white"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      </div>
    </Modal>
  );
}

export function ReferenceLinksBar({ references = [], referenceLink = null, onOpenReference }) {
  const seen = new Set();
  const items = [];

  for (const ref of Array.isArray(references) ? references : []) {
    const url = safeHttpUrl(ref?.url);
    if (url && !seen.has(url)) {
      seen.add(url);
      items.push({ label: ref?.label || 'Reference Document', url });
    }
  }

  const singleUrl = safeHttpUrl(referenceLink);
  if (singleUrl && !seen.has(singleUrl)) {
    seen.add(singleUrl);
    items.push({ label: 'Reference Document', url: singleUrl });
  }

  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {items.map((ref) => (
        <button
          key={ref.url}
          type="button"
          onClick={() => onOpenReference?.(ref)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-white px-3 py-1.5 text-xs font-semibold text-primary-700 shadow-sm transition-colors hover:bg-primary-50 focus-ring"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{ref.label}</span>
        </button>
      ))}
    </div>
  );
}

export function GoogleDocEmbed({
  embedUrl,
  title = 'Document Question',
}) {
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (!embedUrl) return null;

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-2.5">
          <div className="flex items-center gap-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-blue-700 hover:bg-blue-100 focus-ring"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Expand
            </button>
          </div>
        </div>

        <div className="relative bg-slate-50">
          {!loaded && (
            <div className="flex h-[420px] items-center justify-center text-xs font-medium text-slate-500 sm:h-[520px]">
              Loading document preview...
            </div>
          )}
          <iframe
            src={embedUrl}
            title={title}
            onLoad={() => setLoaded(true)}
            className={`w-full border-0 bg-white ${
              loaded ? 'h-[420px] sm:h-[520px]' : 'absolute inset-0 h-[420px] opacity-0 sm:h-[520px]'
            }`}
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>

      <Modal
        open={expanded}
        onClose={() => setExpanded(false)}
        title={title}
        maxWidth="max-w-5xl"
      >
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <iframe
            src={embedUrl}
            title={`${title} (Expanded)`}
            className="h-[75vh] w-full border-0 bg-white"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </Modal>
    </>
  );
}

export function QuestionImage({ src, alt = 'Question diagram' }) {
  const safeSrc = normalizeImageUrl(src);
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!safeSrc) return null;

  return (
    <>
      <div className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
        {failed ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              Unable to load image preview.
            </span>
            <a
              href={safeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline"
            >
              Open image URL
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : (
          <div className="space-y-2">
            <img
              src={safeSrc}
              alt={alt}
              onError={() => setFailed(true)}
              className="mx-auto block h-auto w-full max-w-2xl max-h-96 rounded-xl border border-slate-200 bg-white object-contain"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setZoomed(true)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-primary-600 hover:bg-white hover:underline focus-ring"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                Zoom image
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={zoomed}
        onClose={() => setZoomed(false)}
        title={alt}
        maxWidth="max-w-4xl"
      >
        <div className="flex justify-center">
          <img
            src={safeSrc}
            alt={alt}
            className="max-h-[75vh] w-full max-w-full rounded-xl bg-white object-contain"
          />
        </div>
      </Modal>
    </>
  );
}
