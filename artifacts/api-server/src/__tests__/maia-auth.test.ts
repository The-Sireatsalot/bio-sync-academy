import express from "express";
import session from "express-session";
import { describe, expect, it, vi } from "vitest";
import request from "supertest";

const { authState, insertedConversationValues, aiAdmissionState } = vi.hoisted(() => ({
  authState: { userId: "clerk-maia-user-1" as string | null },
  insertedConversationValues: [] as Array<Record<string, unknown>>,
  aiAdmissionState: { allowed: true },
}));

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: authState.userId }),
}));

vi.mock("../lib/adminSettings", () => ({
  adminSettings: { maiaEnabled: true },
}));

vi.mock("../lib/aiUsage", () => ({
  AI_DISABLED_RESPONSE: "AI services are temporarily unavailable. Please try again later.",
  admitAiOperation: vi.fn(async ({ creditAction, userId }: { creditAction: string; userId?: string | null }) => (
    aiAdmissionState.allowed
      ? {
        requestId: "00000000-0000-4000-8000-000000000001",
        jobId: "00000000-0000-4000-8000-000000000002",
        creditAction,
        userId: userId ?? null,
        isInternal: false,
      }
      : null
  )),
  createTrackedAiStream: vi.fn(async (createStream: () => Promise<unknown>) => createStream()),
}));

vi.mock("../lib/credits", () => ({
  ACTION_COSTS: { maia: 1 },
  ensureUserCredits: vi.fn().mockResolvedValue(undefined),
  deductCredits: vi.fn().mockResolvedValue({ ok: true }),
  isGraceEligible: vi.fn().mockResolvedValue(false),
  recordGraceCredit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/knowledgeBrain", () => ({
  formatKnowledgeForTutor: vi.fn().mockReturnValue(""),
  retrieveLibraryKnowledge: vi.fn().mockResolvedValue({ chunks: [], readySourceCount: 0 }),
}));

vi.mock("../lib/maiaResponse", () => ({
  normalizeMaiaBlock: vi.fn(),
  streamMaiaCompletion: vi.fn().mockImplementation(async (_stream: unknown, res: express.Response) => {
    res.end("data: {\"type\":\"done\"}\n\n");
  }),
  writeMaiaFallback: vi.fn(),
  writeMaiaStreamError: vi.fn(),
}));

vi.mock("../lib/studyCoach", () => ({
  buildStudyCoach: vi.fn().mockReturnValue(undefined),
  studyCoachPrompt: vi.fn().mockReturnValue(""),
}));

vi.mock("../lib/maiaIllustration", () => ({
  buildIllustrationPrompt: vi.fn(),
  generateIllustrationDataUrl: vi.fn(),
  MAIA_ILLUSTRATION_TIMEOUT_MS: 20_000,
}));

vi.mock("../lib/aiProvider", () => ({
  OPENAI_TEXT_MODEL: "test-model",
  getTextClient: vi.fn().mockResolvedValue({
    chat: { completions: { create: vi.fn().mockResolvedValue({}) } },
  }),
  getRecraftImageClient: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  db: {
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        insertedConversationValues.push(values);
        return {
          returning: () => Promise.resolve([{
            id: 1,
            userId: values.userId,
            title: "New MAIA chat",
            settings: values.settings,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-01T00:00:00.000Z"),
          }]),
        };
      },
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([]),
          orderBy: () => Promise.resolve([]),
        }),
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => Promise.resolve(),
      }),
    }),
  },
}));

import educatorRouter from "../routes/educator";
import { sessionCookieOptions } from "../lib/sessionCookie";
import { deductCredits } from "../lib/credits";

const app = express();
app.use(express.json());
app.use("/api", educatorRouter);

const cookieApp = express();
cookieApp.set("trust proxy", 1);
cookieApp.use(session({
  secret: "maia-auth-test-secret",
  resave: false,
  saveUninitialized: false,
  cookie: sessionCookieOptions,
}));
cookieApp.get("/dashboard", (req, res) => {
  req.session.userId = "clerk-maia-user-1";
  res.sendStatus(204);
});

describe("MAIA authentication boundary", () => {
  it("accepts a Clerk-authenticated streaming request before legacy fallbacks", async () => {
    insertedConversationValues.length = 0;
    authState.userId = "clerk-maia-user-1";

    const response = await request(app)
      .post("/api/educator")
      .send({ message: "How do I assess pain?" });

    expect(response.status).toBe(200);
    expect(response.headers["x-maia-conversation-id"]).toBe("1");
    expect(insertedConversationValues[0]?.userId).toBe("clerk-maia-user-1");
  });

  it("rejects a MAIA streaming request without a Clerk or development identity", async () => {
    authState.userId = null;

    const response = await request(app)
      .post("/api/educator")
      .send({ message: "How do I assess pain?" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Authentication required" });
  });

  it("returns 503 before charging when the global AI switch is off", async () => {
    authState.userId = "clerk-maia-user-1";
    aiAdmissionState.allowed = false;
    vi.mocked(deductCredits).mockClear();

    const response = await request(app)
      .post("/api/educator")
      .send({ message: "How do I assess pain?" });

    expect(response.status).toBe(503);
    expect(response.body.error).toMatch(/temporarily unavailable/i);
    expect(deductCredits).not.toHaveBeenCalled();
    aiAdmissionState.allowed = true;
  });

  it("does not spend a guest's daily request while AI is disabled", async () => {
    const guestIp = "198.51.100.27";
    aiAdmissionState.allowed = false;
    const disabled = await request(app)
      .post("/api/educator/guest")
      .set("X-Forwarded-For", guestIp)
      .send({ message: "What does the heart do?" });

    aiAdmissionState.allowed = true;
    const enabled = await request(app)
      .post("/api/educator/guest")
      .set("X-Forwarded-For", guestIp)
      .send({ message: "What does the heart do?" });

    expect(disabled.status).toBe(503);
    expect(enabled.status).toBe(200);
  });

  it("scopes the shared session cookie to the application root", () => {
    expect(sessionCookieOptions).toMatchObject({
      path: "/",
      secure: true,
      sameSite: "none",
    });
  });

  it("emits the shared session cookie with the root path", async () => {
    const response = await request(cookieApp)
      .get("/dashboard")
      .set("X-Forwarded-Proto", "https");

    expect(response.status).toBe(204);
    expect(response.headers["set-cookie"]?.[0]).toContain("Path=/");
  });
});