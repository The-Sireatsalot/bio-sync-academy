/**
 * Tests for the My Library (saved_items) endpoints:
 *   GET    /api/library       — list saved items for the authed user
 *   POST   /api/library/save  — upsert by (userId, kind, title)
 *   DELETE /api/library/:id   — delete own item only
 *
 * All DB I/O and Clerk are mocked — no live credentials or network required.
 */

import { describe, it, expect, vi, beforeAll } from "vitest";
import request from "supertest";

// ─── Hoisted mutable mock state ───────────────────────────────────────────────

const { listRows, upsertedRows, deleteReturn, deleteCalls, makeCol } = vi.hoisted(() => ({
  /** Rows returned by db.select().from().where().orderBy() for GET /api/library */
  listRows: [] as Array<Record<string, unknown>>,
  /** Captures rows passed to db.insert().values() for the upsert tests */
  upsertedRows: [] as Array<Record<string, unknown>>,
  /** What db.delete().where().returning() resolves to (empty = not found / not owned) */
  deleteReturn: [] as Array<{ id: string }>,
  /** Count of delete invocations */
  deleteCalls: [] as Array<unknown>,
  makeCol: (name: string) => ({
    name,
    queryChunks: [],
    mapWith: () => {},
    mapFromDriverValue: (v: unknown) => v,
  }),
}));

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }), // dev-token auth used instead
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

vi.mock("@workspace/db", () => {
  const savedItemsCols = {
    id: makeCol("id"),
    userId: makeCol("user_id"),
    kind: makeCol("kind"),
    title: makeCol("title"),
    content: makeCol("content"),
    savedAt: makeCol("saved_at"),
  };

  return {
    db: {
      select: (_shape?: unknown) => ({
        from: (_table: unknown) => ({
          where: (_cond: unknown) => ({
            orderBy: (_col: unknown) => Promise.resolve([...listRows]),
          }),
        }),
      }),
      insert: (_table: unknown) => ({
        values: (data: Record<string, unknown>) => ({
          onConflictDoUpdate: (_opts: unknown) => ({
            returning: () => {
              upsertedRows.push({ ...data });
              return Promise.resolve([{ id: "item-1", savedAt: new Date().toISOString(), ...data }]);
            },
          }),
        }),
      }),
      delete: (_table: unknown) => ({
        where: (cond: unknown) => ({
          returning: (_shape?: unknown) => {
            deleteCalls.push(cond);
            return Promise.resolve([...deleteReturn]);
          },
        }),
      }),
    },
    pool: { connect: vi.fn() },
    savedItems: savedItemsCols,
    reviewItems: { userId: makeCol("user_id") },
  };
});

// Extra practice router — not under test; avoid side-effects.
vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return {
    generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined),
    default: Router(),
  };
});

// ─── App + dev-auth token ─────────────────────────────────────────────────────

import app from "../app";
import { createDevToken, type DevUser } from "../lib/devAuthTokens";

const DEV_USER: DevUser = {
  id: "dev-user-1",
  name: "Dev User",
  email: "dev@biosync.test",
  plan: "pro",
  avatar: null,
};

let authHeader: string;

beforeAll(() => {
  authHeader = `Bearer ${createDevToken(DEV_USER)}`;
});

// ─── GET /api/library ─────────────────────────────────────────────────────────

describe("GET /api/library", () => {
  it("returns the user's saved items", async () => {
    listRows.length = 0;
    listRows.push({
      id: "a", userId: DEV_USER.id, kind: "drug", title: "Metoprolol",
      content: "Hold if HR < 60", savedAt: new Date().toISOString(),
    });

    const res = await request(app).get("/api/library").set("Authorization", authHeader);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].title).toBe("Metoprolol");
  });

  it("returns empty list when nothing saved", async () => {
    listRows.length = 0;
    const res = await request(app).get("/api/library").set("Authorization", authHeader);
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app).get("/api/library");
    expect(res.status).toBe(401);
  });
});

// ─── POST /api/library/save ───────────────────────────────────────────────────

describe("POST /api/library/save", () => {
  it("saves a valid item scoped to the authed user and returns it", async () => {
    upsertedRows.length = 0;
    const res = await request(app)
      .post("/api/library/save")
      .set("Authorization", authHeader)
      .send({ kind: "skill", title: "Wound assessment", content: "Steps..." });

    expect(res.status).toBe(200);
    expect(res.body.item.kind).toBe("skill");
    expect(upsertedRows).toHaveLength(1);
    expect(upsertedRows[0].userId).toBe(DEV_USER.id);
    expect(upsertedRows[0].title).toBe("Wound assessment");
  });

  it("accepts all four valid kinds", async () => {
    for (const kind of ["drug", "skill", "quiz_explanation", "maia_response"]) {
      const res = await request(app)
        .post("/api/library/save")
        .set("Authorization", authHeader)
        .send({ kind, title: `t-${kind}`, content: "c" });
      expect(res.status).toBe(200);
    }
  });

  it("rejects an invalid kind", async () => {
    const res = await request(app)
      .post("/api/library/save")
      .set("Authorization", authHeader)
      .send({ kind: "news", title: "x", content: "y" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/kind/i);
  });

  it("rejects a missing/blank title", async () => {
    const res = await request(app)
      .post("/api/library/save")
      .set("Authorization", authHeader)
      .send({ kind: "drug", title: "   ", content: "y" });
    expect(res.status).toBe(400);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app)
      .post("/api/library/save")
      .send({ kind: "drug", title: "x", content: "y" });
    expect(res.status).toBe(401);
  });
});

// ─── DELETE /api/library/:id ──────────────────────────────────────────────────

describe("DELETE /api/library/:id", () => {
  it("deletes an owned item", async () => {
    deleteReturn.length = 0;
    deleteReturn.push({ id: "item-1" });

    const res = await request(app).delete("/api/library/item-1").set("Authorization", authHeader);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it("returns 404 when the item doesn't exist or belongs to another user (ownership filter yields no rows)", async () => {
    deleteReturn.length = 0; // simulates WHERE id AND user_id matching nothing
    const res = await request(app)
      .delete("/api/library/someone-elses-item")
      .set("Authorization", authHeader);
    expect(res.status).toBe(404);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app).delete("/api/library/item-1");
    expect(res.status).toBe(401);
  });
});
