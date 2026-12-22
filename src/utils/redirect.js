/**
 * Validates and normalizes internal redirect targets to prevent open-redirect vulnerabilities.
 * Only same-origin relative paths starting with a single `/` are permitted.
 */
export function getSafeRedirectPath(candidate, fallback = '/student/dashboard') {
  if (!candidate || typeof candidate !== 'string') {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return fallback;
    }
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (normalized === '/login') {
      return fallback;
    }
    return normalized;
  } catch {
    return fallback;
  }
}
