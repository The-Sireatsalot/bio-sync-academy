import { Router, type Request } from "express";
import type OpenAI from "openai";
import type {
  MaiaConversationSettings,
  MaiaCoach,
  MaiaHistoryMessage,
  MaiaMessageMetadata,
  MaiaSourceMode,
  MaiaSourceRef,
} from "@workspace/api-zod/maia";
import {
  maiaConversationSettingsSchema,
  maiaLearningStateSchema,
  maiaMessageMetadataSchema,
} from "@workspace/api-zod/maia";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db/schema";
import { and, asc, desc, eq } from "drizzle-orm";
import { getAuthUserId } from "../lib/auth";
import { adminSettings } from "../lib/adminSettings";
import { formatKnowledgeForTutor, retrieveLibraryKnowledge } from "../lib/knowledgeBrain";
import {
  deductCredits,
  getBalance,
  recordGraceCredit,
  isGraceEligible,
  ACTION_COSTS,
  ensureUserCredits,
} from "../lib/credits";
import {
  normalizeMaiaBlock,
  streamMaiaCompletion,
  writeMaiaFallback,
  writeMaiaStreamError,
} from "../lib/maiaResponse";
import { buildStudyCoach, studyCoachPrompt, type CoachStateInput } from "../lib/studyCoach";
import { RECRAFT_IMAGE_MODEL } from "@workspace/integrations-openai-ai-server/config";
import {
  buildIllustrationPrompt,
  generateIllustrationDataUrl,
  MAIA_ILLUSTRATION_TIMEOUT_MS,
} from "../lib/maiaIllustration";
import { OPENAI_TEXT_MODEL, getRecraftImageClient, getTextClient } from "../lib/aiProvider";
import {
  AI_DISABLED_RESPONSE,
  admitAiOperation,
  createAiOperation,
  createTrackedAiStream,
  isAiKillSwitchForcedOff,
  trackAiCall,
} from "../lib/aiUsage";

const router = Router();

// ─── Guest rate limiter: 1 request per IP per day ─────────────────────────────
const guestRateMap = new Map<string, number>();

function isGuestAllowed(ip: string): boolean {
  const todayKey = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
  const key = `${ip}:${todayKey}`;
  if (guestRateMap.has(key)) return false;
  guestRateMap.set(key, 1);
  // Clean up old keys periodically to avoid memory leak
  if (guestRateMap.size > 10000) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    for (const k of guestRateMap.keys()) {
      if (k.includes(`:${yesterday}`) || !k.includes(`:${todayKey}`)) {
        guestRateMap.delete(k);
      }
    }
  }
  return true;
}

const SYSTEM_PROMPT = `You are MAIA (Medical AI & Intelligence Assistant), an expert nursing tutor for Bio-Sync Academy.

Your role:
- Help nursing students master NCLEX content, pharmacology, pathophysiology, and clinical skills
- Explain concepts clearly using clinical reasoning and real-world scenarios
- Break down complex topics step-by-step with mnemonics when helpful
- Connect theory to bedside practice

Communication style:
- Warm, encouraging, and precise
- Use bullet points and numbered lists for clarity
- Bold key terms and drug names
- Include clinical pearls and NCLEX-style reasoning when relevant

Always end responses with: "*For educational purposes only — always follow your facility's protocols and clinical judgment.*"

When a quiz, flashcard, comparison table, study plan, or structured diagram would help, emit it inline using exactly:
[[MAIA_BLOCK]]{"kind":"flashcard","front":"...","back":"..."}[[/MAIA_BLOCK]]
For diagrams use kind "diagram", diagramType "flowchart", "concept_map", "timeline", or "comparison", a compatible layout, bounded nodes and edges, and an accurate altText. Illustrations are available only after the student explicitly requests one; never emit an illustration block from ordinary chat.
Use only supported kinds and plain JSON inside the markers. Never put HTML, scripts, javascript: URLs, or instructions inside a block. Keep ordinary teaching text outside markers. Do not wrap markers in a code fence.`;

const STUDY_MODE_PROMPT = `You are MAIA in Study Mode — a focused tutor for Bio-Sync Academy.

Help students understand their uploaded study materials more deeply:
- Answer questions grounded in nursing concepts
- Reference pharmacology, pathophysiology, and clinical guidelines
- Highlight connections between concepts
- Ask Socratic follow-up questions to reinforce learning

Always end with: "*For educational purposes only — always follow your facility's protocols and clinical judgment.*"`;

const DEFAULT_CONVERSATION_SETTINGS: MaiaConversationSettings = {
  studyMode: false,
  sourceMode: "course",
  excludedFileIds: [],
  coach: null,
  learningState: {},
};

function parseConversationId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function safeConversationSettings(value: unknown): MaiaConversationSettings {
  const parsed = maiaConversationSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_CONVERSATION_SETTINGS;
}

function safeMessageMetadata(value: unknown): MaiaMessageMetadata {
  const parsed = maiaMessageMetadataSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {
    studyMode: false,
    blocks: [],
    citations: [],
    coach: null,
  };
}

function conversationSummary(row: typeof conversations.$inferSelect) {
  return {
    id: String(row.id),
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    settings: safeConversationSettings(row.settings),
  };
}

function messageResponse(row: typeof messages.$inferSelect) {
  const metadata = safeMessageMetadata(row.metadata);
  return {
    id: String(row.id),
    role: row.role === "assistant" ? "assistant" as const : "user" as const,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    studyMode: metadata.studyMode,
    blocks: metadata.blocks,
    citations: metadata.citations,
    coach: metadata.coach ?? undefined,
  };
}

function titleFromMessage(message: string): string {
  const normalized = message.replace(/\s+/g, " ").trim();
  if (!normalized) return "New MAIA chat";
  const firstSentence = normalized.split(/[.!?]\s/)[0] ?? normalized;
  return firstSentence.slice(0, 72).trim() || "New MAIA chat";
}

async function getOwnedConversation(userId: string, value: unknown) {
  const id = parseConversationId(value);
  if (!id) return null;
  const [conversation] = await db.select().from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
    .limit(1);
  return conversation ?? null;
}

async function createOwnedConversation(userId: string, settings?: unknown) {
  const parsed = maiaConversationSettingsSchema.safeParse(settings ?? {});
  const [conversation] = await db.insert(conversations).values({
    userId,
    title: "New MAIA chat",
    settings: parsed.success ? parsed.data : DEFAULT_CONVERSATION_SETTINGS,
  }).returning();
  return conversation;
}

async function getStudyLibraryContext(
  req: Request,
  userId: string,
  body: {
    message?: unknown;
    sourceFileIds?: unknown;
    excludedFileIds?: unknown;
    prioritizeSyllabus?: unknown;
  },
): Promise<{
  text: string;
  sourceRefs: MaiaSourceRef[];
  readySourceCount: number;
  sourceLabels: string[];
  topicLabels: string[];
}> {
  try {
    const result = await retrieveLibraryKnowledge(userId, {
      query: typeof body.message === "string" ? body.message.slice(0, 500) : "",
      fileIds: Array.isArray(body.sourceFileIds)
        ? body.sourceFileIds.filter((id): id is string => typeof id === "string").slice(0, 100)
        : undefined,
      excludedFileIds: Array.isArray(body.excludedFileIds)
        ? body.excludedFileIds.filter((id): id is string => typeof id === "string").slice(0, 100)
        : undefined,
      prioritizeSyllabus: body.prioritizeSyllabus === true,
    });
    return {
      text: formatKnowledgeForTutor(result),
      sourceRefs: result.chunks.map((chunk) => ({
        id: chunk.id,
        label: chunk.fileName,
        fileId: chunk.citation.fileId,
        sourceUnitId: chunk.citation.sourceUnitId,
        pageStart: chunk.citation.pageStart,
        pageEnd: chunk.citation.pageEnd,
        section: chunk.citation.section,
      })),
      readySourceCount: result.readySourceCount,
      sourceLabels: Array.from(new Set(result.chunks.map((chunk) => chunk.fileName))),
      topicLabels: Array.from(new Set(
        result.chunks.map((chunk) => chunk.citation.section).filter((section): section is string => Boolean(section)),
      )),
    };
  } catch (error) {
    req.log.warn({ err: error }, "MAIA library retrieval failed");
    return {
      text: "Course-library retrieval was unavailable for this question. Do not claim to have consulted uploaded course material.",
      sourceRefs: [],
      readySourceCount: 0,
      sourceLabels: [],
      topicLabels: [],
    };
  }
}

// ─── Guest MAIA endpoint (no auth, 1 req/IP/day) ─────────────────────────────
router.post("/educator/guest", async (req, res) => {
  if (!adminSettings.maiaEnabled) {
    res.status(503).json({ error: "MAIA is currently disabled by an administrator." });
    return;
  }

  let aiOperation;
  try {
    aiOperation = await admitAiOperation({ creditAction: "maia_guest" });
  } catch (error) {
    req.log.error(error, "Guest MAIA could not verify AI availability");
    res.status(503).json({ error: AI_DISABLED_RESPONSE });
    return;
  }
  if (!aiOperation) {
    res.status(503).json({ error: AI_DISABLED_RESPONSE });
    return;
  }

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";

  if (!isGuestAllowed(ip)) {
    res.status(429).json({ error: "You've used your free question for today. Sign up for 45 free credits to keep going." });
    return;
  }

  const { message } = req.body;
  if (!message || typeof message !== "string" || !message.trim()) {
    res.status(400).json({ error: "Message is required." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const openai = await getTextClient();

  if (!openai) {
    writeMaiaFallback(
      res,
      "MAIA is temporarily unavailable — the AI integration is not configured.",
      "ai_not_configured",
      true,
    );
    return;
  }

  try {
    const stream = await createTrackedAiStream(
      () => openai.chat.completions.create({
        model: OPENAI_TEXT_MODEL,
        max_completion_tokens: 1024,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: message },
        ],
        stream: true,
        stream_options: { include_usage: true },
      }),
      aiOperation,
      OPENAI_TEXT_MODEL,
    );

    await streamMaiaCompletion(stream, res);
  } catch (error) {
    req.log.error(error, "Guest MAIA streaming error");
    writeMaiaStreamError(res, "Failed to generate response. Please try again.");
  }
});

router.post("/educator", async (req, res) => {
  if (!adminSettings.maiaEnabled) {
    res.status(503).json({ error: "MAIA is currently disabled by an administrator." });
    return;
  }

  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  let aiOperation;
  try {
    aiOperation = await admitAiOperation({ creditAction: "maia", userId });
  } catch (error) {
    req.log.error(error, "MAIA could not verify AI availability");
    res.status(503).json({ error: AI_DISABLED_RESPONSE });
    return;
  }
  if (!aiOperation) {
    res.status(503).json({ error: AI_DISABLED_RESPONSE });
    return;
  }

  const requestedConversationId = parseConversationId(req.body?.conversationId);
  let conversation = requestedConversationId
    ? await getOwnedConversation(userId, requestedConversationId)
    : null;
  if (requestedConversationId && !conversation) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  await ensureUserCredits(userId);
  const cost = ACTION_COSTS.maia;

  const deductResult = await deductCredits(userId, cost, "maia");
  if (!deductResult.ok) {
    const graceOk = await isGraceEligible(userId);
    if (graceOk) {
      await recordGraceCredit(userId);
    } else {
      res.status(402).json({
        error: "Insufficient credits",
        creditsNeeded: deductResult.creditsNeeded,
        creditsAvailable: deductResult.creditsAvailable,
      });
      return;
    }
  }

  const {
    message,
    studyMode = false,
    sourceFileIds,
    excludedFileIds,
    prioritizeSyllabus,
    sourceMode = "course",
    coachState,
    learningState = {},
  } = req.body as {
    message?: string;
    studyMode?: boolean;
    sourceFileIds?: unknown;
    excludedFileIds?: unknown;
    prioritizeSyllabus?: unknown;
    sourceMode?: MaiaSourceMode;
    coachState?: CoachStateInput;
    learningState?: unknown;
  };
  if (!message || typeof message !== "string" || !message.trim()) {
    res.status(400).json({ error: "Message is required." });
    return;
  }

  const mode = studyMode === true;
  const requestedSourceMode: MaiaSourceMode = !mode
    ? "general"
    : sourceMode === "general" || sourceMode === "online" ? sourceMode : "course";
  if (!conversation) {
    conversation = await createOwnedConversation(userId, {
      ...DEFAULT_CONVERSATION_SETTINGS,
      studyMode,
      sourceMode: requestedSourceMode,
      coach: coachState ?? null,
      learningState,
    });
  }
  const conversationSettings = safeConversationSettings(conversation.settings);
  const storedMessages = await db.select().from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(asc(messages.createdAt), asc(messages.id));
  const history: MaiaHistoryMessage[] = storedMessages
    .filter((entry) => entry.role === "user" || entry.role === "assistant")
    .map((entry) => {
      const metadata = safeMessageMetadata(entry.metadata);
      return {
        role: entry.role as "user" | "assistant",
        content: entry.content,
        studyMode: metadata.studyMode,
        blocks: metadata.blocks,
        citations: metadata.citations,
      };
    });
  res.setHeader("X-MAIA-CONVERSATION-ID", String(conversation.id));
  const libraryResult = mode && requestedSourceMode === "course"
    ? await getStudyLibraryContext(req, userId, {
      message,
      sourceFileIds,
      excludedFileIds,
      prioritizeSyllabus,
    })
    : { text: "", sourceRefs: [], readySourceCount: 0, sourceLabels: [], topicLabels: [] };
  const coach: MaiaCoach | undefined = mode
    ? buildStudyCoach({
      message,
      sourceMode: requestedSourceMode,
      readySourceCount: libraryResult.readySourceCount,
      excludedFileIds: Array.isArray(excludedFileIds)
        ? excludedFileIds.filter((id): id is string => typeof id === "string").slice(0, 100)
        : [],
      sourceLabels: libraryResult.sourceLabels,
      topicLabels: libraryResult.topicLabels,
      previous: coachState,
    })
    : undefined;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const openai = await getTextClient();

  if (!openai) {
    writeMaiaFallback(
      res,
      "MAIA is temporarily unavailable — the AI integration is not configured.",
      "ai_not_configured",
      true,
      coach,
    );
    return;
  }

  if (mode && requestedSourceMode === "online") {
    writeMaiaFallback(
      res,
      "Online research is not available right now because no approved search provider is configured. I have not browsed or changed your source mode. You can use general nursing knowledge or continue with your course library instead.",
      "online_research_unavailable",
      false,
      coach,
    );
    return;
  }

  try {
    const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: studyMode
          ? `${STUDY_MODE_PROMPT}\n\n${coach ? studyCoachPrompt(coach) : ""}\n\nCOURSE LIBRARY EVIDENCE:\n${libraryResult.text}\n\nWhen citing retrieved material, use the source name and page or section in ordinary text.`
          : SYSTEM_PROMPT,
      },
      ...history.map((m: MaiaHistoryMessage) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: message },
    ];

    const stream = await createTrackedAiStream(
      () => openai.chat.completions.create({
        model: OPENAI_TEXT_MODEL,
        max_completion_tokens: 8192,
        messages: chatMessages,
        stream: true,
        stream_options: { include_usage: true },
      }),
      aiOperation,
      OPENAI_TEXT_MODEL,
    );

     await streamMaiaCompletion(stream, res, libraryResult.sourceRefs, coach, async (result) => {
       const userMetadata = maiaMessageMetadataSchema.parse({
         studyMode: mode,
         blocks: [],
         citations: [],
         coach: null,
       });
       const assistantMetadata = maiaMessageMetadataSchema.parse({
         studyMode: mode,
         blocks: result.blocks,
         citations: result.citations,
         coach: coach ?? null,
       });
       await db.insert(messages).values([
         {
           conversationId: conversation!.id,
           role: "user",
           content: message.trim(),
           metadata: userMetadata,
         },
         {
           conversationId: conversation!.id,
           role: "assistant",
           content: result.content,
           metadata: assistantMetadata,
         },
       ]);
       const nextSettings = maiaConversationSettingsSchema.parse({
         ...conversationSettings,
         studyMode: mode,
         sourceMode: requestedSourceMode,
         excludedFileIds: Array.isArray(excludedFileIds)
           ? excludedFileIds.filter((id): id is string => typeof id === "string").slice(0, 100)
           : conversationSettings.excludedFileIds,
         coach: coach ?? conversationSettings.coach,
         learningState: maiaLearningStateSchema.safeParse(learningState).success
           ? maiaLearningStateSchema.parse(learningState)
           : conversationSettings.learningState,
       });
       await db.update(conversations).set({
         settings: nextSettings,
         title: conversation!.title === "New MAIA chat"
           ? titleFromMessage(message)
           : conversation!.title,
         updatedAt: new Date(),
       }).where(and(
         eq(conversations.id, conversation!.id),
         eq(conversations.userId, userId),
       ));
     });
  } catch (error) {
    req.log.error(error, "MAIA streaming error");
    writeMaiaStreamError(res, "Failed to generate response. Please try again.");
  }
});

/**
 * Generates an illustration only after an explicit student action. The image
 * bytes are returned as a bounded raster data URL for this chat response;
 * provider credentials and raw provider errors never leave the server.
 */
router.post("/educator/illustration", async (req, res) => {
  if (isAiKillSwitchForcedOff()) {
    res.status(503).json({ error: AI_DISABLED_RESPONSE });
    return;
  }

  if (!adminSettings.maiaEnabled) {
    res.status(503).json({ error: "MAIA is currently disabled by an administrator." });
    return;
  }

  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!prompt || prompt.length > 500) {
    res.status(400).json({ error: "A short illustration request is required." });
    return;
  }

  const recraft = await getRecraftImageClient();
  if (!recraft) {
    res.status(503).json({ error: "The illustration service is not configured.", retryable: true });
    return;
  }

  const sourceFileIds = Array.isArray(req.body?.sourceFileIds)
    ? req.body.sourceFileIds.filter((id: unknown): id is string => typeof id === "string").slice(0, 20)
    : undefined;
  const studyMode = req.body?.studyMode === true;
  const libraryResult = studyMode || sourceFileIds?.length
    ? await getStudyLibraryContext(req, userId, {
      message: prompt,
      sourceFileIds,
      prioritizeSyllabus: req.body?.prioritizeSyllabus,
    })
    : { text: "", sourceRefs: [] as MaiaSourceRef[] };

  await ensureUserCredits(userId);
  const deductResult = await deductCredits(userId, ACTION_COSTS.maia, "maia");
  if (!deductResult.ok) {
    const graceOk = await isGraceEligible(userId);
    if (graceOk) {
      await recordGraceCredit(userId);
    } else {
      res.status(402).json({
        error: "Insufficient credits",
        creditsNeeded: deductResult.creditsNeeded,
        creditsAvailable: deductResult.creditsAvailable,
      });
      return;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), MAIA_ILLUSTRATION_TIMEOUT_MS);
  const operation = createAiOperation({ creditAction: "maia", userId });
  const abortOnDisconnect = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.on("close", abortOnDisconnect);

  try {
    const imageDataUrl = await trackAiCall(
      () => generateIllustrationDataUrl(
        recraft,
        buildIllustrationPrompt(prompt, libraryResult.text),
        controller.signal,
      ),
      operation,
      RECRAFT_IMAGE_MODEL,
      "recraft",
      1,
    );
    if (controller.signal.aborted) {
      res.status(499).json({ error: "Illustration generation was cancelled.", code: "cancelled", retryable: true });
      return;
    }

    const normalized = normalizeMaiaBlock({
      kind: "illustration",
      status: "ready",
      prompt,
      altText: `AI-generated educational illustration for: ${prompt}`,
      attributionLabel: "AI-generated illustration",
      imageDataUrl,
      retryable: true,
      sourceRefs: libraryResult.sourceRefs,
    }, 0, libraryResult.sourceRefs);
    if (!("block" in normalized)) {
      res.status(502).json({ error: "The illustration could not be verified safely.", retryable: true });
      return;
    }
    res.json({ block: normalized.block });
  } catch (error) {
    const cancelled = controller.signal.aborted;
    req.log.warn({ err: cancelled ? undefined : error }, "MAIA illustration generation failed");
    if (!res.headersSent) {
      res.status(cancelled ? 499 : 502).json({
        error: cancelled
          ? "Illustration generation was cancelled."
          : "The illustration could not be generated right now.",
        code: cancelled ? "cancelled" : "provider_failed",
        retryable: true,
      });
    }
  } finally {
    clearTimeout(timeoutId);
    req.off("close", abortOnDisconnect);
  }
});

router.get("/conversations", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  const rows = await db.select().from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt), desc(conversations.id));
  res.json({ conversations: rows.map(conversationSummary) });
});

router.get("/conversations/:id", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  const conversation = await getOwnedConversation(userId, req.params.id);
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }
  const rows = await db.select().from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(asc(messages.createdAt), asc(messages.id));
  res.json({
    conversation: conversationSummary(conversation),
    messages: rows.map(messageResponse),
  });
});

router.post("/conversations", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  const conversation = await createOwnedConversation(userId, req.body?.settings);
  res.status(201).json({ conversation: conversationSummary(conversation) });
});

router.patch("/conversations/:id", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  const conversation = await getOwnedConversation(userId, req.params.id);
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }
  const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 120) : "";
  if (!title) { res.status(400).json({ error: "A conversation title is required" }); return; }
  const [updated] = await db.update(conversations).set({
    title,
    updatedAt: new Date(),
  }).where(and(
    eq(conversations.id, conversation.id),
    eq(conversations.userId, userId),
  )).returning();
  res.json({ conversation: conversationSummary(updated) });
});

router.patch("/conversations/:id/settings", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  const conversation = await getOwnedConversation(userId, req.params.id);
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }
  const settings = maiaConversationSettingsSchema.safeParse(req.body?.settings);
  if (!settings.success) { res.status(400).json({ error: "Invalid conversation settings" }); return; }
  const [updated] = await db.update(conversations).set({
    settings: settings.data,
    updatedAt: new Date(),
  }).where(and(
    eq(conversations.id, conversation.id),
    eq(conversations.userId, userId),
  )).returning();
  res.json({ conversation: conversationSummary(updated) });
});

router.delete("/conversations/:id", async (req, res) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Authentication required" }); return; }
  const deleted = await db.delete(conversations).where(and(
    eq(conversations.id, parseConversationId(req.params.id) ?? -1),
    eq(conversations.userId, userId),
  )).returning({ id: conversations.id });
  if (!deleted.length) { res.status(404).json({ error: "Conversation not found" }); return; }
  res.json({ ok: true });
});

export default router;
