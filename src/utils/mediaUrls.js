const GOOGLE_DOC_PUBLISHED_RE =
  /https?:\/\/docs\.google\.com\/document\/d\/e\/([a-zA-Z0-9_-]+)(?:\/[^\s)\]]*)?/i;
const GOOGLE_DOC_STANDARD_RE =
  /https?:\/\/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)(?:\/[^\s)\]]*)?/i;

const DRIVE_FILE_RE =
  /^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i;

export function parseGoogleDocUrl(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;

  const pubMatch = rawText.match(GOOGLE_DOC_PUBLISHED_RE);
  if (pubMatch) {
    const pubId = pubMatch[1];
    return {
      originalUrl: pubMatch[0],
      embedUrl: `https://docs.google.com/document/d/e/${pubId}/pub?embedded=true`,
      openUrl: `https://docs.google.com/document/d/e/${pubId}/pub`,
    };
  }

  const stdMatch = rawText.match(GOOGLE_DOC_STANDARD_RE);
  if (stdMatch) {
    const docId = stdMatch[1];
    return {
      originalUrl: stdMatch[0],
      embedUrl: `https://docs.google.com/document/d/${docId}/preview`,
      openUrl: `https://docs.google.com/document/d/${docId}/view`,
    };
  }

  return null;
}

export function extractGoogleDocFromQuestion(question) {
  if (!question) return { doc: null, remainingPrompt: '' };

  const promptText = String(question.question || '');
  const fromDocUrl = parseGoogleDocUrl(question.docUrl);
  const fromPrompt = parseGoogleDocUrl(promptText);
  const doc = fromDocUrl || fromPrompt;

  if (!doc) {
    return { doc: null, remainingPrompt: promptText };
  }

  let remainingPrompt = promptText;
  if (fromPrompt?.originalUrl) {
    remainingPrompt = remainingPrompt
      .replace(fromPrompt.originalUrl, '')
      .replace(/\[\s*\]\(\s*\)/g, '')
      .trim();
  }

  return { doc, remainingPrompt };
}

export function normalizeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }

    const fileMatch = trimmed.match(DRIVE_FILE_RE);
    if (fileMatch) {
      return `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=w1600`;
    }

    if (parsed.hostname.toLowerCase() === 'drive.google.com') {
      const id = parsed.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/thumbnail?id=${id}&sz=w1600`;
      }
    }

    return parsed.toString();
  } catch {
    return '';
  }
}

export function collectQuestionImages(question) {
  if (!question) return [];
  const rawList = [];
  if (question.imageUrl) rawList.push(question.imageUrl);
  if (question.image) rawList.push(question.image);
  if (Array.isArray(question.images)) {
    rawList.push(...question.images);
  }
  const seen = new Set();
  const normalized = [];
  for (const item of rawList) {
    const url = normalizeImageUrl(item);
    if (url && !seen.has(url)) {
      seen.add(url);
      normalized.push(url);
    }
  }
  return normalized;
}
