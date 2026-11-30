import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(), list: vi.fn(), updateStatus: vi.fn(), updateNotification: vi.fn(),
  notify: vi.fn(), isAdmin: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ db: {}, modelInquiries: {} }));
vi.mock("../lib/modelInquiries", async importOriginal => ({
  ...await importOriginal<typeof import("../lib/modelInquiries")>(),
  createModelInquiry: mocks.create,
  listModelInquiries: mocks.list,
  updateModelInquiryStatus: mocks.updateStatus,
  updateModelInquiryNotification: mocks.updateNotification,
}));
vi.mock("../lib/admin", () => ({ isAdmin: mocks.isAdmin }));
vi.mock("../lib/modelInquiryEmail", () => ({ emailNewModelInquiry: mocks.notify }));
vi.mock("../lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn() } }));

import router from "../routes/modelInquiries";
import { parseModelInquiryInput } from "../lib/modelInquiries";

const id = "1189f09e-7283-4f69-8a28-2fd0677f4af1";
const quote = {
  type: "school_quote", submissionId: id, name: "Fixture Teacher",
  organization: "Fixture School", role: "Instructor", email: "fixture@example.test",
  phone: "", modelVersion: "small-no-stand", quantity: 2, neededBy: "2027-01-15",
  purchaseDocument: "invoice", taxExempt: "not_sure", notes: "For classroom teaching.", website: "",
};
const suggestion = {
  type: "different_model", submissionId: id, name: "Fixture Teacher",
  organization: "", email: "fixture@example.test", requestedAnatomy: "Renal anatomy",
  teachingUse: "Undergraduate nursing", quantity: 1, notes: "", website: "",
};
const row = {
  id, submissionId: id, type: "school_quote", fields: { name: "Fixture Teacher" },
  status: "new", notificationStatus: "pending", notificationSentAt: null,
  createdAt: new Date("2026-11-12T00:00:00Z"), updatedAt: new Date("2026-11-12T00:00:00Z"),
};
let ipCounter = 0;
function makeApp(emailOff = false) {
  const app = express();
  if (emailOff) app.locals.modelInquiryEmailMode = "off";
  app.set("trust proxy", true);
  app.use(express.json(), router);
  return app;
}
function submit(payload: unknown, ip = `192.0.2.${++ipCounter}`, emailOff = false) {
  return request(makeApp(emailOff)).post("/models/inquiries").set("X-Forwarded-For", ip).send(payload as object);
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("FEATURE_MODEL_INQUIRIES", "true");
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({ inquiry: row, created: true });
  mocks.notify.mockResolvedValue(undefined);
  mocks.updateNotification.mockResolvedValue(undefined);
  mocks.isAdmin.mockResolvedValue(true);
  mocks.list.mockResolvedValue([row]);
  mocks.updateStatus.mockResolvedValue({ ...row, status: "replied" });
});

afterEach(() => vi.unstubAllEnvs());

describe("public model inquiries", () => {
  it.each([quote, suggestion])("accepts a valid $type inquiry and sends one owner notification", async payload => {
    const response = await submit(payload);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ message: "Your inquiry has been received." });
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      submissionId: id, type: payload.type,
      fields: expect.objectContaining({ email: "fixture@example.test" }),
    }));
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.updateNotification).toHaveBeenCalledWith(id, "sent");
    expect(mocks.isAdmin).not.toHaveBeenCalled();
  });

  it("does not send a second notification for a duplicate submission", async () => {
    mocks.create.mockResolvedValueOnce({ inquiry: row, created: true })
      .mockResolvedValueOnce({ inquiry: row, created: false });
    await submit(quote);
    await submit(quote);
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.updateNotification).toHaveBeenCalledTimes(1);
  });

  it("records new notifications as skipped in development email-off mode without calling Gmail", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      const response = await submit(quote, undefined, true);
      expect(response.status).toBe(201);
      expect(mocks.notify).not.toHaveBeenCalled();
      expect(mocks.updateNotification).toHaveBeenCalledTimes(1);
      expect(mocks.updateNotification).toHaveBeenCalledWith(id, "skipped");
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("keeps duplicate protection in development email-off mode", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    mocks.create.mockResolvedValueOnce({ inquiry: row, created: true })
      .mockResolvedValueOnce({ inquiry: row, created: false });
    try {
      expect((await submit(quote, undefined, true)).status).toBe(201);
      expect((await submit(quote, undefined, true)).status).toBe(201);
      expect(mocks.create).toHaveBeenCalledTimes(2);
      expect(mocks.notify).not.toHaveBeenCalled();
      expect(mocks.updateNotification).toHaveBeenCalledTimes(1);
      expect(mocks.updateNotification).toHaveBeenCalledWith(id, "skipped");
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("returns 404 in production even with the flag on and never accesses storage or Gmail", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect((await submit(quote, undefined, true)).status).toBe(404);
      expect(mocks.create).not.toHaveBeenCalled();
      expect(mocks.notify).not.toHaveBeenCalled();
      expect(mocks.updateNotification).not.toHaveBeenCalled();
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("accepts a honeypot submission without storing or emailing it", async () => {
    expect((await submit({ ...quote, website: "spam.invalid" })).status).toBe(201);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it.each([
    { ...quote, name: "<script>bad</script>" },
    { ...quote, notes: "x".repeat(2001) },
    { ...quote, email: "invalid" },
    { ...quote, quantity: 0 },
    { ...quote, quantity: 1.5 },
    { ...quote, modelVersion: "unlisted" },
    { ...quote, neededBy: "2026-02-30" },
    { ...quote, neededBy: "not-a-date" },
    { ...quote, extra: "not allowed" },
    { ...suggestion, teachingUse: "" },
    { ...suggestion, requestedAnatomy: "<b>heart</b>" },
  ])("rejects invalid or HTML input without storing it", async payload => {
    expect((await submit(payload)).status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("rate-limits by IP across form types", async () => {
    const ip = `198.51.100.${++ipCounter}`;
    for (let i = 0; i < 5; i++) expect((await submit(i % 2 ? suggestion : quote, ip)).status).toBe(201);
    expect((await submit(quote, ip)).status).toBe(429);
    expect(mocks.create).toHaveBeenCalledTimes(5);
  });

  it("keeps a stored inquiry accepted when email fails, and records failure", async () => {
    mocks.notify.mockRejectedValue(new Error("Fixture mail failure"));
    expect((await submit(quote)).status).toBe(201);
    expect(mocks.updateNotification).toHaveBeenCalledWith(id, "failed");
  });

  it("shows an explicit error when persistence fails and does not send email", async () => {
    mocks.create.mockRejectedValue(new Error("Fixture database failure"));
    expect((await submit(quote)).status).toBe(503);
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("stores only normalized form fields, not the honeypot or submission key in fields", () => {
    const result = parseModelInquiryInput({ ...quote, name: "  Fixture Teacher  " });
    expect(result.fields.name).toBe("Fixture Teacher");
    expect(result.fields).not.toHaveProperty("website");
    expect(result.fields).not.toHaveProperty("submissionId");
  });
});

describe("model inquiries admin guard", () => {
  it("denies list and status changes before accessing stored inquiries", async () => {
    mocks.isAdmin.mockResolvedValue(false);
    const app = makeApp();
    expect((await request(app).get("/admin/model-inquiries")).status).toBe(403);
    expect((await request(app).patch(`/admin/model-inquiries/${id}`).send({ status: "replied" })).status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.updateStatus).not.toHaveBeenCalled();
  });
  it("lists stored inquiry fields and updates only an allowlisted status", async () => {
    const app = makeApp();
    const list = await request(app).get("/admin/model-inquiries");
    expect(list.status).toBe(200);
    expect(list.body.inquiries[0]).toMatchObject({ id, fields: row.fields, status: "new" });
    const update = await request(app).patch(`/admin/model-inquiries/${id}`).send({ status: "replied" });
    expect(update.status).toBe(200);
    expect(update.body.inquiry.status).toBe("replied");
    expect(mocks.updateStatus).toHaveBeenCalledWith(id, "replied");
    expect((await request(app).patch(`/admin/model-inquiries/${id}`).send({ status: "paid" })).status).toBe(400);
    expect((await request(app).patch(`/admin/model-inquiries/${id}`).send({ status: "closed", fields: {} })).status).toBe(400);
  });
});

describe("inquiry feature default-deny", () => {
  it.each([
    ["development", undefined], ["development", "false"],
    ["production", undefined], ["production", "true"], ["test", "true"],
  ])("returns 404 before any side effects in %s with flag %s", async (environment, flag) => {
    vi.stubEnv("NODE_ENV", environment);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", flag);
    const app = makeApp();
    expect((await request(app).post("/models/inquiries").send(quote)).status).toBe(404);
    expect((await request(app).get("/admin/model-inquiries")).status).toBe(404);
    expect((await request(app).patch(`/admin/model-inquiries/${id}`).send({ status: "closed" })).status).toBe(404);
    for (const mock of Object.values(mocks)) expect(mock).not.toHaveBeenCalled();
  });

  it("does not intercept an unrelated router mounted after inquiries", async () => {
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "false");
    const app = makeApp();
    app.get("/unrelated", (_req, res) => { res.json({ ok: true }); });
    expect((await request(app).get("/unrelated")).body).toEqual({ ok: true });
  });
});
