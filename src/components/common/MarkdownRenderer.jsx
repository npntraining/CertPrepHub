import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { ZoomIn } from 'lucide-react';
import { Modal } from './Modal';
import { normalizeImageUrl } from '@/utils/mediaUrls';

function sanitizeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function MarkdownRenderer({ content = '', className = '', enableImageZoom = true }) {
  const [zoomSrc, setZoomSrc] = useState(null);

  if (!content) return null;

  return (
    <>
      <div
        className={`prose prose-sm prose-slate max-w-none text-slate-800 prose-p:my-1.5 prose-p:leading-relaxed prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-pre:my-2 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-code:before:content-none prose-code:after:content-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 ${className}`}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          urlTransform={(url) => sanitizeUrl(url)}
          components={{
            a: ({ href, children, ...props }) => {
              const safeHref = sanitizeUrl(href);
              if (!safeHref) return <span>{children}</span>;
              return (
                <a
                  href={safeHref}
                  target={safeHref.startsWith('http') ? '_blank' : undefined}
                  rel={safeHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                  className="text-primary-600 underline hover:text-primary-700"
                  {...props}
                >
                  {children}
                </a>
              );
            },
            img: ({ src, alt }) => {
              const safeSrc = normalizeImageUrl(src);
              if (!safeSrc) return null;
              return (
                <span className="my-2 block w-full">
                  <img
                    src={safeSrc}
                    alt={alt || 'Question diagram'}
                    loading="lazy"
                    className="mx-auto block h-auto w-full max-w-2xl max-h-80 rounded-lg border border-slate-200 bg-white object-contain"
                  />
                  {enableImageZoom && (
                    <button
                      type="button"
                      onClick={() => setZoomSrc({ src: safeSrc, alt })}
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      Zoom image
                    </button>
                  )}
                </span>
              );
            },
          }}
        >
          {String(content)}
        </ReactMarkdown>
      </div>

      {enableImageZoom && (
        <Modal
          open={Boolean(zoomSrc)}
          onClose={() => setZoomSrc(null)}
          title={zoomSrc?.alt || 'Image Preview'}
          maxWidth="max-w-4xl"
        >
          {zoomSrc && (
            <div className="flex justify-center">
              <img
                src={zoomSrc.src}
                alt={zoomSrc.alt || 'Expanded view'}
                className="max-h-[75vh] w-auto max-w-full rounded-lg"
              />
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
