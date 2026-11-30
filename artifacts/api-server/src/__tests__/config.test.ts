import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import configRouter from "../routes/config";

function createApp() {
  const app = express();
  app.use("/api", configRouter);
  return app;
}

describe("GET /api/config/features", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults pathwaysPublic to false", async () => {
    vi.stubEnv("FEATURE_PATHWAYS_PUBLIC", "");

    const response = await request(createApp()).get("/api/config/features");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ pathwaysPublic: false });
  });

  it("returns only the enabled boolean feature flag", async () => {
    vi.stubEnv("FEATURE_PATHWAYS_PUBLIC", "true");

    const response = await request(createApp()).get("/api/config/features");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ pathwaysPublic: true });
  });
});
