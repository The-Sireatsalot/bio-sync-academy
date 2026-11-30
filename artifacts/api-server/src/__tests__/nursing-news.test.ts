import { afterEach, describe, it, expect, vi } from "vitest";
import { _clearNewsCacheForTests, getNursingNews, parseFeed } from "../lib/nursingNews";

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>Test Feed</title>
  <item>
    <title><![CDATA[Nurses achieve legislative victory &amp; more]]></title>
    <link>https://example.com/article-1</link>
    <description><![CDATA[<p>A <b>big win</b> for nursing advocacy&hellip;</p>]]></description>
    <pubDate>Tue, 18 Aug 2026 10:00:00 +0000</pubDate>
    <media:content url="https://example.com/img1.png" medium="image"/>
  </item>
  <item>
    <title>Second article</title>
    <link>https://example.com/article-2</link>
    <description>&lt;img src="https://example.com/inline.jpg" /&gt; Plain description here.</description>
  </item>
  <item>
    <title></title>
    <link>https://example.com/no-title</link>
  </item>
</channel>
</rss>`;

describe("parseFeed", () => {
  it("normalizes items with title, link, description, image, and date", () => {
    const items = parseFeed(SAMPLE_RSS, "ANA");
    expect(items).toHaveLength(2); // item without a title is skipped

    const first = items[0];
    expect(first.title).toBe("Nurses achieve legislative victory & more");
    expect(first.url).toBe("https://example.com/article-1");
    expect(first.description).toContain("A big win for nursing advocacy");
    expect(first.description).not.toContain("<p>");
    expect(first.imageUrl).toBe("https://example.com/img1.png");
    expect(first.source).toBe("ANA");
    expect(first.publishedAt).toBe("2026-08-18T10:00:00.000Z");
  });

  it("falls back to inline <img> for the thumbnail and null date", () => {
    const items = parseFeed(SAMPLE_RSS, "Nursing Times");
    const second = items[1];
    expect(second.imageUrl).toBe("https://example.com/inline.jpg");
    expect(second.publishedAt).toBeNull();
    expect(second.description).toContain("Plain description here.");
  });

  it("returns an empty array for malformed/non-RSS content", () => {
    expect(parseFeed("<html>not a feed</html>", "ANA")).toEqual([]);
    expect(parseFeed("", "ANA")).toEqual([]);
  });

  it("caps descriptions at 220 characters", () => {
    const long = `<rss><channel><item><title>t</title><link>https://x.com/a</link><description>${"a".repeat(500)}</description></item></channel></rss>`;
    const [item] = parseFeed(long, "ANA");
    expect(item.description.length).toBeLessThanOrEqual(220);
  });
});

describe("getNursingNews", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    _clearNewsCacheForTests();
  });

  it("caches by UTC calendar day rather than a rolling 24-hour window", async () => {
    vi.useFakeTimers({ now: new Date("2026-09-24T23:59:00.000Z") });
    const fetchMock = vi.fn().mockImplementation(async () => new Response(SAMPLE_RSS, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const first = await getNursingNews();
    const sameDay = await getNursingNews();

    expect(first.date).toBe("2026-09-24");
    expect(first.isStale).toBe(false);
    expect(sameDay).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    vi.setSystemTime(new Date("2026-09-25T00:00:00.000Z"));
    const nextDay = await getNursingNews();

    expect(nextDay.date).toBe("2026-09-25");
    expect(nextDay.isStale).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("marks the most recent headlines as stale when every feed fails on a new day", async () => {
    vi.useFakeTimers({ now: new Date("2026-09-24T12:00:00.000Z") });
    const fetchMock = vi.fn().mockImplementation(async () => new Response(SAMPLE_RSS, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const fresh = await getNursingNews();
    vi.setSystemTime(new Date("2026-09-25T12:00:00.000Z"));
    fetchMock.mockImplementation(async () => new Response("", { status: 503 }));

    const fallback = await getNursingNews();

    expect(fallback.date).toBe("2026-09-25");
    expect(fallback.isStale).toBe(true);
    expect(fallback.headlines).toEqual(fresh.headlines);
  });
});
