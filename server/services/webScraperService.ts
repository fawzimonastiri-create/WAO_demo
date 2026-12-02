import dns from 'dns/promises';
import net from 'net';

export interface ScrapedPageResult {
  url: string;
  ok: boolean;
  statusCode?: number;
  title?: string;
  textExcerpt?: string;
  contentType?: string;
  error?: string;
  fetchedAt: string;
}

const MAX_BODY_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 10_000;

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

export async function validatePublicHttpUrl(rawUrl: string): Promise<{ valid: boolean; parsed?: URL; reason?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'URL invalide' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Seuls les protocoles HTTP/HTTPS sont autorisés' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return { valid: false, reason: 'Hôte local ou interne bloqué (protection SSRF)' };
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { valid: false, reason: 'Adresse IP privée ou réservée bloquée (protection SSRF)' };
    }
    return { valid: true, parsed };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.some((r) => isPrivateOrBlockedIp(r.address))) {
      return { valid: false, reason: 'Résolution DNS vers une adresse privée bloquée (protection SSRF)' };
    }
  } catch {
    // Let fetch report DNS resolution failure cleanly if hostname cannot be resolved
  }

  return { valid: true, parsed };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function isTextLikeContentType(contentType: string): boolean {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  if (!ct) return true; // fallback to body check
  if (ct.startsWith('text/')) return true;
  return (
    ct === 'application/xhtml+xml' ||
    ct === 'application/xml' ||
    ct === 'application/rss+xml' ||
    ct === 'application/atom+xml' ||
    ct === 'application/json' ||
    ct.endsWith('+xml') ||
    ct.endsWith('+json')
  );
}

export function extractReadableTextFromHtml(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';

  const withoutScripts = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ');

  const text = decodeHtmlEntities(withoutScripts.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

  return { title, text };
}

/**
 * Récupère une page web publique côté serveur en respectant la protection SSRF.
 */
export async function fetchPublicWebPage(rawUrl: string): Promise<ScrapedPageResult> {
  const fetchedAt = new Date().toISOString();
  const check = await validatePublicHttpUrl(rawUrl);
  if (!check.valid || !check.parsed) {
    return {
      url: rawUrl,
      ok: false,
      error: check.reason || 'URL refusée',
      fetchedAt,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(check.parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'ICCMappingIntelligenceBot/1.0 (+observatoire-icc)',
        Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9',
      },
    });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok) {
      return {
        url: rawUrl,
        ok: false,
        statusCode: response.status,
        contentType,
        error: `HTTP ${response.status} ${response.statusText}`,
        fetchedAt,
      };
    }

    if (!isTextLikeContentType(contentType)) {
      return {
        url: response.url || rawUrl,
        ok: false,
        statusCode: response.status,
        contentType,
        error: `Contenu binaire ou média ignoré (${contentType})`,
        fetchedAt,
      };
    }

    const arrayBuf = await response.arrayBuffer();
    const sliced = arrayBuf.byteLength > MAX_BODY_BYTES ? arrayBuf.slice(0, MAX_BODY_BYTES) : arrayBuf;
    const rawText = new TextDecoder('utf-8', { fatal: false }).decode(sliced);

    if (contentType.includes('html') || rawText.trim().startsWith('<')) {
      const { title, text } = extractReadableTextFromHtml(rawText);
      return {
        url: response.url || rawUrl,
        ok: true,
        statusCode: response.status,
        contentType,
        title: title || check.parsed.hostname,
        textExcerpt: text.slice(0, 12000),
        fetchedAt,
      };
    }

    return {
      url: response.url || rawUrl,
      ok: true,
      statusCode: response.status,
      contentType,
      title: check.parsed.hostname,
      textExcerpt: rawText.slice(0, 12000),
      fetchedAt,
    };
  } catch (err: any) {
    return {
      url: rawUrl,
      ok: false,
      error: err?.name === 'AbortError' ? 'Délai dépassé (10s)' : err?.message || 'Erreur réseau',
      fetchedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
