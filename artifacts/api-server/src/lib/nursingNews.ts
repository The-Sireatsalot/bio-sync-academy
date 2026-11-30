/**
 * Nursing news fetcher — pulls RSS feeds from reputable nursing sources,
 * normalizes the top headlines, and caches them in memory by UTC calendar day.
 */

export interface NewsHeadline {
  title: string;
  description: string;
  url: string;
  imageUrl: string | null;
  source: string;
  publishedAt: string | null;
}

interface FeedSource {
  source: string;
  url: string;
}

// Reputable nursing/healthcare RSS feeds. American Nurse Journal is the
// official journal of the American Nurses Association (ANA). Nurse.com's feed
// (and several other WordPress nursing feeds) block server-side requests with
// a 403, so KFF Health News' nurses feed stands in as the third reputable
// source that is reliably reachable.
const FEEDS: FeedSource[] = [
  { source: "ANA", url: "https://www.myamericannurse.com/feed/" },
  { source: "KFF Health News", url: "https://kffhealthnews.org/tag/nurses/feed/" },
  { source: "Nursing Times", url: "https://www.nursingtimes.net/feed/" },
];

const MAX_HEADLINES = 5;
const FETCH_TIMEOUT_MS = 8000;

// ─── Simple in-memory cache (one entry per UTC calendar day) ─────────────────

export interface NursingNewsResult {
  headlines: NewsHeadline[];
  date: string;
  isStale: boolean;
}

const cache = new Map<string, { data: NewsHeadline[]; fetchedAt: number }>();

function getUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function getFreshCached(date: string): NewsHeadline[] | null {
  return cache.get(date)?.data ?? null;
}

function getMostRecentCached(): NewsHeadline[] | null {
  const recent = [...cache.values()].sort((a, b) => b.fetchedAt - a.fetchedAt)[0];
  return recent?.data ?? null;
}

function setCache(date: string, data: NewsHeadline[]) {
  cache.set(date, { data, fetchedAt: Date.now() });
}

// ─── RSS parsing helpers (regex-based; avoids an XML parser dependency) ───────

function extractTag(block: string, tag: string): string {
  // Handles <tag>…</tag> and CDATA
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const m = block.match(re);
  if (!m) return "";
  let val = m[1].trim();
  const cdata = val.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdata) val = cdata[1].trim();
  return val;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8230;|&hellip;/g, "…")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractImage(block: string): string | null {
  // media:content / media:thumbnail url attribute
  const media = block.match(/<media:(?:content|thumbnail)[^>]*url="([^"]+)"/i);
  if (media) return media[1];
  // enclosure with an image type
  const enclosure = block.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image\/[^"]*"/i)
    || block.match(/<enclosure[^>]*type="image\/[^"]*"[^>]*url="([^"]+)"/i);
  if (enclosure) return enclosure[1];
  // first <img> in content/description HTML (raw or entity-encoded)
  const img = block.match(/(?:<|&lt;)img[^>]*?src=(?:"|&quot;)(https?:\/\/[^"&]+)(?:"|&quot;)/i);
  if (img) return img[1];
  return null;
}

export function parseFeed(xml: string, source: string): NewsHeadline[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const headlines: NewsHeadline[] = [];
  for (const block of items) {
    const title = stripHtml(extractTag(block, "title"));
    const link = stripHtml(extractTag(block, "link"));
    if (!title || !link) continue;
    const rawDesc = extractTag(block, "description") || extractTag(block, "content:encoded");
    const description = stripHtml(rawDesc).slice(0, 220);
    const pubDate = extractTag(block, "pubDate");
    const publishedAt = pubDate ? new Date(pubDate).toISOString() : null;
    headlines.push({
      title,
      description,
      url: link,
      imageUrl: extractImage(block),
      source,
      publishedAt,
    });
  }
  return headlines;
}

async function fetchFeed(feed: FeedSource): Promise<NewsHeadline[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        // Browser-like UA — several feeds 403 non-browser user agents
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseFeed(xml, feed.source);
  } catch {
    return []; // per-feed failure is non-fatal
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns up to 5 current nursing headlines, interleaved across sources,
 * newest-leaning, cached by UTC calendar day. If every feed fails on a new
 * day, the most recent cached headlines are returned and marked stale.
 */
export async function getNursingNews(): Promise<NursingNewsResult> {
  const date = getUtcDate();
  const cached = getFreshCached(date);
  if (cached) return { headlines: cached, date, isStale: false };

  const results = await Promise.all(FEEDS.map(fetchFeed));
  const anySuccess = results.some(r => r.length > 0);

  if (!anySuccess) {
    const stale = getMostRecentCached();
    if (stale && stale.length > 0) return { headlines: stale, date, isStale: true };
    throw new Error("All nursing news feeds failed");
  }

  // Interleave sources so one feed doesn't dominate the 5 slots
  const merged: NewsHeadline[] = [];
  const queues = results.map(r => [...r]);
  while (merged.length < MAX_HEADLINES && queues.some(q => q.length > 0)) {
    for (const q of queues) {
      if (merged.length >= MAX_HEADLINES) break;
      const item = q.shift();
      if (item) merged.push(item);
    }
  }

  setCache(date, merged);
  return { headlines: merged, date, isStale: false };
}

/**
 * Looks up a headline by exact URL among the currently served headlines
 * (fetching them first if needed). Used by the summarize route so summaries
 * are only generated from server-validated content — never arbitrary
 * client-supplied text.
 */
export async function findCachedHeadline(url: string): Promise<NewsHeadline | null> {
  try {
    const result = await getNursingNews();
    return result.headlines.find(h => h.url === url) ?? null;
  } catch {
    return null;
  }
}

/** Test-only: clear the in-memory cache. */
export function _clearNewsCacheForTests() {
  cache.clear();
}
