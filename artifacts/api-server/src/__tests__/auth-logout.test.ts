import express from "express";
import session from "express-session";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

vi.mock("@clerk/express", () => ({
  getAuth: () => ({ userId: null }),
  clerkClient: { users: { getUser: vi.fn() } },
}));

vi.mock("../stripe/storage", () => ({
  storage: {
    getUser: vi.fn(),
    getSubscription: vi.fn(),
  },
}));

vi.mock("../lib/adminSettings", () => ({
  adminSettings: {},
}));

vi.mock("../lib/clerkUserDirectory", () => ({
  reconcileClerkIdentity: vi.fn(),
  recordClerkDirectorySyncFailure: vi.fn(),
}));

import authRouter from "../routes/auth";

describe("development session logout", () => {
  it("destroys the cookie-backed Dev Login identity", async () => {
    const app = express();
    app.use(express.json());
    app.use(session({
      secret: "auth-logout-test",
      resave: false,
      saveUninitialized: false,
    }));
    app.post("/seed-dev-session", (req, res) => {
      req.session.user = {
        id: "dev-user-1",
        name: "Dev User",
        email: "dev@biosync.test",
        plan: "pro",
        avatar: null,
      };
      req.session.userId = "dev-user-1";
      res.sendStatus(204);
    });
    app.use("/api", authRouter);

    const agent = request.agent(app);
    await agent.post("/seed-dev-session").expect(204);
    await agent.get("/api/auth/me").expect(200, {
      id: "dev-user-1",
      name: "Dev User",
      email: "dev@biosync.test",
      plan: "pro",
      avatar: null,
    });

    await agent.post("/api/auth/logout").expect(200, { ok: true });
    await agent.get("/api/auth/me").expect(401, { error: "Not authenticated" });
  });
});