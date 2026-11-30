import { Router } from "express";
import { getAuthUserId } from "../lib/auth";
import { getNursingNews, findCachedHeadline } from "../lib/nursingNews";
import { createDailyLimiter } from "../lib/tierLimits";
import { OPENAI_TEXT_MODEL, getTextClient } from "../lib/aiProvider";

const router = Router();

// Daily cap on AI news summaries — free: 5/day, paid: 30/day
const summaryLimiter = createDailyLimiter({
  action: "news_summary",
  freeLimit: 5,
  proLimit: 30,
});

/**
 * GET /api/news/nursing — top 5 current nursing headlines (UTC-day server cache).
 */
router.get("/news/nursing", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const result = await getNursingNews();
    res.json(result);
  } catch (error) {
    req.log.error(error, "Nursing news fetch failed");
    res.status(502).json({ error: "Couldn't load today's news" });
  }
});

/**
 * POST /api/news/nursing/summarize — streams a brief MAIA summary (SSE) for
 * one headline. The headline is identified by its `url` and validated against
 * the server-side cached feed (client text is never summarized directly).
 * Rate-limited per user per day. Same streaming setup as the MAIA educator routes.
 */
router.post("/news/nursing/summarize", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const { url } = req.body ?? {};
  if (!url || typeof url !== "string" || url.length > 2048) {
    res.status(400).json({ error: "Article url is required." });
    return;
  }

  const headline = await findCachedHeadline(url);
  if (!headline) {
    res.status(404).json({ error: "Article not found in today's headlines." });
    return;
  }

  const { allowed, remaining } = await summaryLimiter.checkAndIncrement(userId);
  if (!allowed) {
    res.status(429).json({ error: "You've reached today's summary limit — check back tomorrow." });
    return;
  }
  void remaining;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const openai = await getTextClient();
  if (!openai) {
    res.write(`data: ${JSON.stringify({ content: "MAIA is temporarily unavailable — the AI integration is not configured." })}\n\n`);
    res.write("data: [DONE]\n\n");
    res.end();
    return;
  }

  try {
    const stream = await openai.chat.completions.create({
      model: OPENAI_TEXT_MODEL,
      max_completion_tokens: 512,
      messages: [
        {
          role: "system",
          content:
            "You are MAIA, an expert nursing tutor. Summarize the given nursing news headline in ONE concise paragraph (3-4 sentences) for a nursing student: what happened and why it matters to nursing practice or education. Plain prose, no headings or bullet points.",
        },
        {
          role: "user",
          content: `Headline: ${headline.title}\n\nDescription: ${headline.description}`,
        },
      ],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    req.log.error(error, "News summary streaming error");
    res.write(`data: ${JSON.stringify({ error: "Failed to generate summary. Please try again." })}\n\n`);
    res.write("data: [DONE]\n\n");
    res.end();
  }
});

export default router;
