export const DEFAULT_CANONICAL_ORIGIN =
  'https://ais-pre-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app';

export function resolveCanonicalBaseUrl(envAppUrl?: string): string {
  const candidate = (envAppUrl || '').trim();
  if (!candidate || candidate === 'MY_APP_URL') {
    return DEFAULT_CANONICAL_ORIGIN;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    }
  } catch {
    // Fall back to default canonical origin
  }
  return DEFAULT_CANONICAL_ORIGIN;
}

export function buildAbsoluteAssetUrl(baseUrl: string, assetPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${cleanBase}${cleanPath}`;
}

export function rewriteHtmlSeoUrls(html: string, envAppUrl?: string): string {
  const resolved = resolveCanonicalBaseUrl(envAppUrl);
  if (resolved === DEFAULT_CANONICAL_ORIGIN) {
    return html;
  }
  return html.split(DEFAULT_CANONICAL_ORIGIN).join(resolved);
}
