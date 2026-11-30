/**
 * Integration tests for the PDF upload → pathway generation pipeline.
 *
 * All external dependencies (Clerk, DB, AI, credits) are mocked so the tests
 * run without any live services. Auth is handled via the dev bearer-token
 * mechanism (HMAC-signed, accepted by getAuthUserId in non-production mode).
 */

import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import request from "supertest";
import fs from "fs";
import JSZip from "jszip";
import { deflateRawSync } from "node:zlib";

// ─── Hoisted spies / shared state ────────────────────────────────────────────
// vi.mock factories are hoisted to the top of the file, before any variable
// declarations, so values that need to be referenced in factories must use
// vi.hoisted() to be available at hoist time.

const { insertPathwaySpy, mockFileRecords } = vi.hoisted(() => ({
  insertPathwaySpy: vi.fn().mockResolvedValue(undefined),
  // In-memory store used by the @workspace/db mock.
  // Each uploaded file record is pushed here on db.insert(); select() reads from it.
  mockFileRecords: [] as Array<Record<string, unknown>>,
}));

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

// ─── @workspace/db mock ───────────────────────────────────────────────────────
// Provides a chainable Drizzle-compatible db stub backed by mockFileRecords.
// The `files` export contains minimal column-like objects so drizzle-orm helpers
// (eq, inArray, and) don't throw when building their SQL AST nodes.

vi.mock("@workspace/db", () => {
  // Returns an object that can be:
  //   - directly awaited (generation.ts: await db.select(...).from(...).where(...))
  //   - chained with .orderBy() (files.ts GET: .where(...).orderBy(...))
  //   - chained with .limit()  (files.ts DELETE: .where(...).limit(1))
  const makeWhereResult = (resultFn: () => Promise<Array<Record<string, unknown>>>) => ({
    orderBy: (_col: unknown) => resultFn(),
    limit: (n: number) => resultFn().then((rows) => rows.slice(0, n)),
    then(
      onFulfilled: (v: Array<Record<string, unknown>>) => unknown,
      onRejected: (e: unknown) => unknown,
    ) {
      return resultFn().then(onFulfilled, onRejected);
    },
    catch(fn: (e: unknown) => unknown) {
      return resultFn().catch(fn);
    },
    finally(fn: () => void) {
      return resultFn().finally(fn);
    },
  });

  // Minimal column-like object.  drizzle-orm's eq/inArray/and build an SQL AST
  // and need columns with these properties to avoid throwing.
  const makeCol = (name: string) => ({
    name,
    queryChunks: [],
    mapWith: () => {},
    mapFromDriverValue: (v: unknown) => v,
  });

  return {
    db: {
      insert: (_table: unknown) => ({
        values: (data: Record<string, unknown>) => ({
          returning: (_shape: unknown) => {
            const record: Record<string, unknown> = { ...data, createdAt: new Date() };
            mockFileRecords.push(record);
            return Promise.resolve([record]);
          },
        }),
      }),
      select: (_shape: unknown) => ({
        from: (_table: unknown) => ({
          where: (_cond: unknown) =>
            makeWhereResult(() => Promise.resolve([...mockFileRecords])),
          orderBy: (_col: unknown) => Promise.resolve([...mockFileRecords]),
        }),
      }),
      delete: (_table: unknown) => ({
        where: (_cond: unknown) => Promise.resolve(),
      }),
    },
    pool: { connect: vi.fn() },
    // files schema columns — used by routes as arguments to eq/inArray/desc
    files: {
      id: makeCol("id"),
      name: makeCol("name"),
      size: makeCol("size"),
      mimeType: makeCol("mime_type"),
      userId: makeCol("user_id"),
      createdAt: makeCol("created_at"),
      diskPath: makeCol("disk_path"),
      textContent: makeCol("text_content"),
      charCount: makeCol("char_count"),
      status: makeCol("status"),
    },
  };
});

// Capture pathway writes so we can assert module counts
vi.mock("../lib/pathwayDb", () => ({
  insertPathway: insertPathwaySpy,
  appendModules: vi.fn().mockResolvedValue(undefined),
  loadFullPathway: vi.fn().mockResolvedValue(null),
}));

// Generation job persistence is a dedicated DB-access module (not the generic
// @workspace/db mock above, which only models the `files` table) — back it
// with a simple in-memory map so status/result polling behaves like the real
// implementation without needing a second table modeled in the db mock.
vi.mock("../lib/generationJobs", () => {
  const jobs = new Map<string, Record<string, unknown>>();
  return {
    createGenerationJob: vi.fn(async (job: Record<string, unknown>) => {
      jobs.set(job.id as string, {
        ...job,
        status: "queued",
        progress: 0,
        pathwayId: null,
        error: null,
        refunded: false,
        updatedAt: new Date(),
      });
    }),
    getGenerationJob: vi.fn(async (id: string) => jobs.get(id) ?? null),
    updateGenerationJob: vi.fn(async (id: string, patch: Record<string, unknown>) => {
      const existing = jobs.get(id);
      if (existing) jobs.set(id, { ...existing, ...patch, updatedAt: new Date() });
    }),
    pruneGenerationJobs: vi.fn().mockResolvedValue(undefined),
    reconcileOrphanedGenerationJobs: vi.fn().mockResolvedValue(0),
  };
});

// Credits: keep all constants intact but mock DB-touching functions
vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits: vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser: vi.fn().mockResolvedValue(undefined),
    deductCredits: vi.fn().mockResolvedValue({
      ok: true,
      freeDeducted: 45,
      paidDeducted: 0,
      newFreeBalance: 0,
      newPaidBalance: 0,
    }),
    addCredits: vi.fn().mockResolvedValue(undefined),
    refundPathwayGenerationCredits: vi.fn().mockResolvedValue(undefined),
  };
});

// AI integration: null openai → accessing .chat throws inside processUnit →
// caught per-chunk → fallback lesson builder used for every chunk → pathway
// still produced with correct structure.
vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: null,
}));

// rtf-parser: the package's default export (direct function call) never fires
// its callback in the test environment. Mock it to resolve synchronously so
// RTF tests don't hang.  Calls with a valid RTF prefix succeed; anything else
// is treated as a parse error — both paths are caught by extractText's
// try/catch and still return 201 "ready".
vi.mock("rtf-parser", () => {
  const stub = (
    input: string,
    cb: (err: Error | null, doc: { content: Array<{ value?: string; content?: unknown[] }> } | null) => void,
  ) => {
    if (typeof input === "string" && input.trimStart().startsWith("{\\rtf")) {
      cb(null, { content: [{ value: "RTF extracted text" }] });
    } else {
      cb(new Error("rtf-parser: not valid RTF"), null);
    }
  };
  stub.string = stub;
  stub.stream = stub;
  return { default: stub };
});

// Extra practice is a bonus add-on; skip in tests to avoid DB calls.
// The default export must be a real Express Router or router.use() throws.
vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return {
    generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined),
    default: Router(),
  };
});

// ─── App + auth token ────────────────────────────────────────────────────────

import app from "../app";
import { inflateRawBounded } from "../routes/files";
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

afterEach(() => {
  insertPathwaySpy.mockClear();
  // Clear the in-memory file store between tests so records don't bleed over.
  mockFileRecords.length = 0;
});

// ─── Minimal valid PDF fixture (pre-computed, contains extractable text) ──────
//
// Contains: "Nursing Education Test PDF Content for Bio Sync Academy"
// Verified parseable by pdf-parse v2 (correct xref offsets baked in).
const TEST_PDF_B64 =
  "JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKCjIgMCBvYmoKPDwvVHlwZS9QYWdlcy9LaWRzWzMgMCBSXS9Db3VudCAxPj4KZW5kb2JqCgozIDAgb2JqCjw8L1R5cGUvUGFnZS9QYXJlbnQgMiAwIFIvTWVkaWFCb3hbMCAwIDYxMiA3OTJdL0NvbnRlbnRzIDQgMCBSL1Jlc291cmNlczw8L0ZvbnQ8PC9GMSA1IDAgUj4+Pj4+PgplbmRvYmoKCjQgMCBvYmoKPDwvTGVuZ3RoIDg3Pj4Kc3RyZWFtCkJUIC9GMSAxMiBUZiA3MiA3MjAgVGQgKE51cnNpbmcgRWR1Y2F0aW9uIFRlc3QgUERGIENvbnRlbnQgZm9yIEJpbyBTeW5jIEFjYWRlbXkpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKCjUgMCBvYmoKPDwvVHlwZS9Gb250L1N1YnR5cGUvVHlwZTEvQmFzZUZvbnQvSGVsdmV0aWNhPj4KZW5kb2JqCgp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1NSAwMDAwMCBuIAowMDAwMDAwMTA3IDAwMDAwIG4gCjAwMDAwMDAyMjAgMDAwMDAgbiAKMDAwMDAwMDM1NSAwMDAwMCBuIAp0cmFpbGVyCjw8L1NpemUgNi9Sb290IDEgMCBSPj4Kc3RhcnR4cmVmCjQxOQolJUVPRgo=";

const TEST_PDF_BUF = Buffer.from(TEST_PDF_B64, "base64");

// ─── Minimal valid PPTX fixture ───────────────────────────────────────────────
//
// A structurally complete PPTX (ZIP of Office Open XML) containing slide text:
//   "Nursing Pharmacology NCLEX Review Slides"
//   "Beta blockers reduce heart rate and blood pressure"
// Verified parseable by officeparser v7 (ast.toText() returns 91 chars).
const TEST_PPTX_B64 =
  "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" +
  "bC5yZWxzVVQFAAOPKINqdXgLAAEE6AMAAAToAwAAUEsBAh4DFAAAAAgAiHsRXZK7T/8GAQAAvAEA" +
  "ABUAGAAAAAAAAQAAAKSBgQQAAHBwdC9zbGlkZXMvc2xpZGUxLnhtbFVUBQADjyiDanV4CwABBOgD" +
  "AAAE6AMAAFBLAQIeAwoAAAAAAIh7EV0AAAAAAAAAAAAAAAARABgAAAAAAAAAEADtQdYFAABwcHQv" +
  "c2xpZGVMYXlvdXRzL1VUBQADjyiDanV4CwABBOgDAAAE6AMAAFBLAQIeAwoAAAAAAIh7EV0AAAAA" +
  "AAAAAAAAAAAXABgAAAAAAAAAEADtQSEGAABwcHQvc2xpZGVMYXlvdXRzL19yZWxzL1VUBQADjyiD" +
  "anV4CwABBOgDAAAE6AMAAFBLAQIeAxQAAAAIAIh7EV2T4lH+uAAAADsBAAAsABgAAAAAAAEAAACk" +
  "gXIGAABwcHQvc2xpZGVMYXlvdXRzL19yZWxzL3NsaWRlTGF5b3V0MS54bWwucmVsc1VUBQADjyiD" +
  "anV4CwABBOgDAAAE6AMAAFBLAQIeAxQAAAAIAIh7EV0wOENhoQAAAPUAAAAhABgAAAAAAAEAAACk" +
  "gZAHAABwcHQvc2xpZGVMYXlvdXRzL3NsaWRlTGF5b3V0MS54bWxVVAUAA48og2p1eAsAAQToAwAA" +
  "BOgDAABQSwECHgMKAAAAAACIexFdAAAAAAAAAAAAAAAAEQAYAAAAAAAAABAA7UGMCAAAcHB0L3Ns" +
  "aWRlTWFzdGVycy9VVAUAA48og2p1eAsAAQToAwAABOgDAABQSwECHgMKAAAAAACIexFdAAAAAAAA" +
  "AAAAAAAAFwAYAAAAAAAAABAA7UHXCAAAcHB0L3NsaWRlTWFzdGVycy9fcmVscy9VVAUAA48og2p1" +
  "eAsAAQToAwAABOgDAABQSwECHgMUAAAACACIexFdgVHH37gAAAA7AQAALAAYAAAAAAABAAAApIEo" +
  "CQAAcHB0L3NsaWRlTWFzdGVycy9fcmVscy9zbGlkZU1hc3RlcjEueG1sLnJlbHNVVAUAA48og2p1" +
  "eAsAAQToAwAABOgDAABQSwECHgMUAAAACACIexFdy/D9HeAAAACUAQAAIQAYAAAAAAABAAAApIFG" +
  "CgAAcHB0L3NsaWRlTWFzdGVycy9zbGlkZU1hc3RlcjEueG1sVVQFAAOQKINqdXgLAAEE6AMAAATo" +
  "AwAAUEsBAh4DFAAAAAgAiHsRXRkCKWP4AAAAzQEAABQAGAAAAAAAAQAAAKSBgQsAAHBwdC9wcmVz" +
  "ZW50YXRpb24ueG1sVVQFAAOPKINqdXgLAAEE6AMAAAToAwAAUEsBAh4DFAAAAAgAiHsRXdZgosUT" +
  "AQAANQMAABMAGAAAAAAAAQAAAKSBxwwAAFtDb250ZW50X1R5cGVzXS54bWxVVAUAA48og2p1eAsA" +
  "AQToAwAABOgDAABQSwUGAAAAABMAEwDSBgAAJw4AAAAA";

const TEST_PPTX_BUF = Buffer.from(TEST_PPTX_B64, "base64");

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Poll the generation status endpoint until the job is done or a timeout fires. */
async function waitForGeneration(
  generationId: string,
  timeoutMs = 10_000,
  intervalMs = 200,
): Promise<{ status: string; pathwayId?: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const resp = await request(app)
      .get(`/api/generation/${generationId}/status`)
      .set("Authorization", authHeader);
    const body = resp.body as { status: string; pathwayId?: string };
    if (body.status === "ready" || body.status === "error") return body;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Generation did not complete within ${timeoutMs}ms`);
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("POST /api/files — PDF upload", () => {
  it("accepts a PDF and returns a file record with charCount > 0", async () => {
    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", TEST_PDF_BUF, {
        filename: "nursing-notes.pdf",
        contentType: "application/pdf",
      });

    expect(resp.status).toBe(201);
    const { files } = resp.body as {
      files: Array<{ id: string; name: string; charCount: number; status: string }>;
    };
    expect(files).toHaveLength(1);
    const [file] = files;
    expect(file.id).toBeTruthy();
    expect(file.name).toBe("nursing-notes.pdf");
    expect(file.charCount).toBeGreaterThan(0);
    expect(file.status).toBe("ready");
  });
});

describe("POST /api/generation/pathway — pathway generation", () => {
  it("generates a pathway from an uploaded PDF with at least one module", async () => {
    // Step 1: upload the PDF
    const uploadResp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", TEST_PDF_BUF, {
        filename: "study-material.pdf",
        contentType: "application/pdf",
      });

    expect(uploadResp.status).toBe(201);
    const fileId = (
      uploadResp.body as { files: Array<{ id: string }> }
    ).files[0].id;
    expect(fileId).toBeTruthy();

    // Step 2: kick off pathway generation
    const genResp = await request(app)
      .post("/api/generation/pathway")
      .set("Authorization", authHeader)
      .send({ fileIds: [fileId], title: "Test Pathway" });

    expect(genResp.status).toBe(202);
    const { generationId } = genResp.body as { generationId: string };
    expect(generationId).toBeTruthy();

    // Step 3: wait for the background job to complete
    const result = await waitForGeneration(generationId);
    expect(result.status).toBe("ready");

    // Step 4: verify insertPathway was called with at least one module
    expect(insertPathwaySpy).toHaveBeenCalledOnce();
    const [pathwayInput] = insertPathwaySpy.mock.calls[0] as [
      { modules: Array<{ steps: Array<Record<string, unknown>> }> },
    ];
    expect(pathwayInput.modules.length).toBeGreaterThanOrEqual(1);
    pathwayInput.modules.flatMap(module => module.steps).forEach(step => {
      expect(step).not.toHaveProperty("sourceAnchors");
      expect(step).not.toHaveProperty("conceptKeys");
    });
  });

  it("rejects the whole request when one of several requested file IDs doesn't resolve", async () => {
    const uploadResp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", TEST_PDF_BUF, {
        filename: "valid-file.pdf",
        contentType: "application/pdf",
      });
    expect(uploadResp.status).toBe(201);
    const validFileId = (uploadResp.body as { files: Array<{ id: string }> }).files[0].id;

    const genResp = await request(app)
      .post("/api/generation/pathway")
      .set("Authorization", authHeader)
      .send({ fileIds: [validFileId, "does-not-exist"], title: "Test Pathway" });

    // Must fail clearly instead of silently generating from just the valid file.
    expect(genResp.status).toBe(400);
    expect(genResp.body.missingFileIds).toEqual(["does-not-exist"]);
    expect(insertPathwaySpy).not.toHaveBeenCalled();
  });
});

describe("POST /api/files — DOCX upload", () => {
  it("accepts a DOCX file and returns a file record (mammoth extracts text where possible)", async () => {
    // The endpoint accepts DOCX via mammoth. A fake/corrupt DOCX will fail
    // mammoth extraction (caught internally), yielding charCount 0 but still
    // a 201 response with status "ready".
    const fakeDocxBytes = Buffer.from("PK\x03\x04fake docx content");

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", fakeDocxBytes, {
        filename: "my-notes.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ id: string; name: string; status: string }>;
    };
    expect(uploadedFiles).toHaveLength(1);
    expect(uploadedFiles[0].name).toBe("my-notes.docx");
    expect(uploadedFiles[0].status).toBe("ready");
  });
});

describe("POST /api/files — PPTX upload", () => {
  it("extracts text from a valid PPTX and returns charCount > 0", async () => {
    // Uses TEST_PPTX_BUF — a structurally complete PPTX with known slide text.
    // Verifies that the officeparser v7 ast.toText() fix actually works end-to-end.
    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", TEST_PPTX_BUF, {
        filename: "pharmacology-slides.pptx",
        contentType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });

    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ id: string; name: string; charCount: number; status: string }>;
    };
    expect(uploadedFiles).toHaveLength(1);
    expect(uploadedFiles[0].name).toBe("pharmacology-slides.pptx");
    expect(uploadedFiles[0].status).toBe("ready");
    // Real extraction must produce text — this is the key assertion proving
    // officeparser v7's ast.toText() is wired correctly.
    expect(uploadedFiles[0].charCount).toBeGreaterThan(0);
  });

  it("accepts a fake PPTX archive and returns status 'ready' with charCount 0", async () => {
    // A fake PPTX (ZIP-based format). officeparser will fail to parse this,
    // but the route catches the error and still returns 201 with charCount 0.
    const fakePptxBytes = Buffer.from("PK\x03\x04fake pptx content that is not a real presentation");

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", fakePptxBytes, {
        filename: "lecture-slides.pptx",
        contentType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });

    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ id: string; name: string; status: string; charCount: number }>;
    };
    expect(uploadedFiles).toHaveLength(1);
    expect(uploadedFiles[0].name).toBe("lecture-slides.pptx");
    expect(uploadedFiles[0].status).toBe("ready");
    // Corrupt file → extraction fails gracefully → charCount is 0, not a 500
    expect(uploadedFiles[0].charCount).toBe(0);
  });

  it("does not crash when a PPTX file is completely corrupt (random bytes)", async () => {
    const corruptBytes = Buffer.from([0xff, 0xfe, 0x00, 0x01, 0xde, 0xad, 0xbe, 0xef]);

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", corruptBytes, {
        filename: "corrupt.pptx",
        contentType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });

    // The server must not return 500 — it catches extraction errors gracefully.
    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ status: string }>;
    };
    expect(uploadedFiles[0].status).toBe("ready");
  });
});

describe("POST /api/files — RTF upload", () => {
  it("accepts a valid-looking RTF file and returns a file record with status 'ready'", async () => {
    // Minimal RTF structure — rtf-parser should parse this and extract the text.
    const validRtfContent = "{\\rtf1\\ansi\\deff0 {\\fonttbl {\\f0 Helvetica;}} \\f0\\fs24 Nursing pharmacology notes for NCLEX review.}";
    const rtfBytes = Buffer.from(validRtfContent, "utf-8");

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", rtfBytes, {
        filename: "nursing-notes.rtf",
        contentType: "application/rtf",
      });

    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ id: string; name: string; status: string; charCount: number }>;
    };
    expect(uploadedFiles).toHaveLength(1);
    expect(uploadedFiles[0].name).toBe("nursing-notes.rtf");
    expect(uploadedFiles[0].status).toBe("ready");
  });

  it("does not crash when an RTF file is completely corrupt (random bytes)", async () => {
    const corruptBytes = Buffer.from([0xff, 0xfe, 0x00, 0x01, 0xde, 0xad, 0xbe, 0xef]);

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", corruptBytes, {
        filename: "corrupt.rtf",
        contentType: "application/rtf",
      });

    // The server must not return 500 — the rtf-parser error is caught gracefully.
    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ status: string }>;
    };
    expect(uploadedFiles[0].status).toBe("ready");
  });
});

describe("POST /api/files — EPUB upload", () => {
  async function createEpub(entries: Record<string, string>): Promise<Buffer> {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
    zip.file(
      "META-INF/container.xml",
      '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    );
    for (const [name, content] of Object.entries(entries)) zip.file(name, content);
    return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  }

  function forgeZipUncompressedSize(archive: Buffer, entryName: string, forgedSize: number): Buffer {
    const forged = Buffer.from(archive);
    for (let offset = 0; offset <= forged.length - 30; offset++) {
      const signature = forged.readUInt32LE(offset);
      const isLocalHeader = signature === 0x04034b50;
      const isCentralHeader = signature === 0x02014b50;
      if (!isLocalHeader && !isCentralHeader) continue;
      const nameLengthOffset = offset + (isLocalHeader ? 26 : 28);
      const nameLength = forged.readUInt16LE(nameLengthOffset);
      const nameOffset = offset + (isLocalHeader ? 30 : 46);
      if (nameOffset + nameLength > forged.length) continue;
      if (forged.toString("utf8", nameOffset, nameOffset + nameLength) === entryName) {
        forged.writeUInt32LE(forgedSize, offset + (isLocalHeader ? 22 : 24));
      }
      offset = nameOffset + nameLength - 1;
    }
    return forged;
  }

  it("extracts only linear spine chapters in declared reading order", async () => {
    const epubBytes = await createEpub({
      "OPS/package.opf": `<?xml version="1.0"?>
        <package><manifest>
          <item id="second" href="chapter-2.xhtml" media-type="application/xhtml+xml"/>
          <item id="first" href="chapter-10.xhtml" media-type="application/xhtml+xml"/>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="appendix" href="appendix.xhtml" media-type="application/xhtml+xml"/>
        </manifest><spine>
          <itemref idref="first"/>
          <itemref idref="nav"/>
          <itemref idref="appendix" linear="no"/>
          <itemref idref="second"/>
        </spine></package>`,
      "OPS/chapter-2.xhtml": "<html><body>Second chapter text</body></html>",
      "OPS/chapter-10.xhtml": "<html><body>First chapter text</body></html>",
      "OPS/nav.xhtml": "<html><body>Navigation duplicate text</body></html>",
      "OPS/appendix.xhtml": "<html><body>Nonlinear appendix text</body></html>",
    });

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", epubBytes, {
        filename: "valid.epub",
        contentType: "application/epub+zip",
      });

    expect(resp.status).toBe(201);
    const text = String(mockFileRecords[0]?.textContent ?? "");
    expect(text.indexOf("First chapter text")).toBeLessThan(text.indexOf("Second chapter text"));
    expect(text).not.toContain("Navigation duplicate text");
    expect(text).not.toContain("Nonlinear appendix text");
  });

  it("rejects high-expansion EPUB chapter content without decompressing it", async () => {
    const epubBytes = await createEpub({
      "OPS/package.opf": `<package><manifest>
        <item id="bomb" href="bomb.xhtml" media-type="application/xhtml+xml"/>
        </manifest><spine><itemref idref="bomb"/></spine></package>`,
      "OPS/bomb.xhtml": `<html><body>${"A".repeat(2 * 1024 * 1024 + 1)}</body></html>`,
    });

    expect(epubBytes.byteLength).toBeLessThan(25_000);
    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", epubBytes, {
        filename: "expansion.epub",
        contentType: "application/epub+zip",
      });

    expect(resp.status).toBe(201);
    expect((resp.body as { files: Array<{ charCount: number }> }).files[0].charCount).toBe(0);
  });

  it("bounds inflation when a chapter lies about its uncompressed size", async () => {
    const archive = await createEpub({
      "OPS/package.opf": `<package><manifest>
        <item id="bomb" href="bomb.xhtml" media-type="application/xhtml+xml"/>
        </manifest><spine><itemref idref="bomb"/></spine></package>`,
      "OPS/bomb.xhtml": `<html><body>${"A".repeat(2 * 1024 * 1024 + 1)}</body></html>`,
    });
    const forged = forgeZipUncompressedSize(archive, "OPS/bomb.xhtml", 100);

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", forged, {
        filename: "forged-chapter.epub",
        contentType: "application/epub+zip",
      });

    expect(resp.status).toBe(201);
    expect((resp.body as { files: Array<{ charCount: number }> }).files[0].charCount).toBe(0);
  });

  it("uses the native inflater output ceiling rather than ZIP metadata", async () => {
    const compressed = deflateRawSync(Buffer.from("A".repeat(3 * 1024 * 1024)));
    await expect(inflateRawBounded(compressed, 1024 * 1024)).rejects.toMatchObject({
      code: "ERR_BUFFER_TOO_LARGE",
    });
  });

  it("bounds inflation when container metadata lies about its uncompressed size", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
    zip.file(
      "META-INF/container.xml",
      `<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles><!--${"A".repeat(1024 * 1024 + 1)}--></container>`,
    );
    zip.file("OPS/package.opf", "<package><manifest/><spine/></package>");
    const archive = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    const forged = forgeZipUncompressedSize(archive, "META-INF/container.xml", 100);

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", forged, {
        filename: "forged-metadata.epub",
        contentType: "application/epub+zip",
      });

    expect(resp.status).toBe(201);
    expect((resp.body as { files: Array<{ charCount: number }> }).files[0].charCount).toBe(0);
  });

  it("rejects an EPUB whose compressed upload exceeds 25 MB", async () => {
    const oversizedArchive = Buffer.alloc(25 * 1024 * 1024 + 1, 0x41);
    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", oversizedArchive, {
        filename: "oversized.epub",
        contentType: "application/epub+zip",
      });

    expect(resp.status).toBe(400);
    expect(String(resp.body.error)).toContain("File too large");
  });

  it("accepts an EPUB file and returns a file record with status 'ready'", async () => {
    // A fake EPUB (ZIP-based format). JSZip will fail to parse this,
    // but the route catches the error and still returns 201 with charCount 0.
    const fakeEpubBytes = Buffer.from("PK\x03\x04fake epub content that is not a real ebook");

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", fakeEpubBytes, {
        filename: "textbook.epub",
        contentType: "application/epub+zip",
      });

    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ id: string; name: string; status: string; charCount: number }>;
    };
    expect(uploadedFiles).toHaveLength(1);
    expect(uploadedFiles[0].name).toBe("textbook.epub");
    expect(uploadedFiles[0].status).toBe("ready");
    // Corrupt file → extraction fails gracefully → charCount is 0, not a 500
    expect(uploadedFiles[0].charCount).toBe(0);
  });

  it("does not crash when an EPUB file is completely corrupt (random bytes)", async () => {
    const corruptBytes = Buffer.from([0xff, 0xfe, 0x00, 0x01, 0xde, 0xad, 0xbe, 0xef]);

    const resp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", corruptBytes, {
        filename: "corrupt.epub",
        contentType: "application/epub+zip",
      });

    // The server must not return 500 — the JSZip error is caught gracefully.
    expect(resp.status).toBe(201);
    const { files: uploadedFiles } = resp.body as {
      files: Array<{ status: string }>;
    };
    expect(uploadedFiles[0].status).toBe("ready");
  });
});

describe("File persistence across server restarts", () => {
  it("retrieves file textContent from the database even after the on-disk file is deleted", async () => {
    // Step 1: upload a PDF — text is extracted and stored in the DB (mockFileRecords)
    const uploadResp = await request(app)
      .post("/api/files")
      .set("Authorization", authHeader)
      .attach("files", TEST_PDF_BUF, {
        filename: "pharmacology-notes.pdf",
        contentType: "application/pdf",
      });

    expect(uploadResp.status).toBe(201);
    const { files: uploadedFiles } = uploadResp.body as {
      files: Array<{ id: string; charCount: number }>;
    };
    const fileId = uploadedFiles[0].id;
    // Confirm text was extracted and written to the DB record
    expect(uploadedFiles[0].charCount).toBeGreaterThan(0);

    // Step 2: simulate a server restart by deleting the on-disk copy.
    //   Before this fix, files lived only in /tmp and were wiped on every restart.
    //   After this fix, textContent is persisted in the DB so generation can
    //   proceed even when the disk file is gone.
    const diskRecord = mockFileRecords.find((r) => r.id === fileId);
    expect(diskRecord).toBeDefined();
    const diskPath = diskRecord!.diskPath as string;
    if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    // Confirm disk file is truly gone
    expect(fs.existsSync(diskPath)).toBe(false);

    // Step 3: trigger pathway generation — must succeed using DB-stored textContent,
    //   NOT by re-reading the (now-deleted) disk file
    const genResp = await request(app)
      .post("/api/generation/pathway")
      .set("Authorization", authHeader)
      .send({ fileIds: [fileId], title: "Pharmacology Pathway" });

    expect(genResp.status).toBe(202);
    const { generationId } = genResp.body as { generationId: string };

    // Step 4: generation must complete successfully — not return 400 "No matching files"
    const result = await waitForGeneration(generationId);
    expect(result.status).toBe("ready");

    // Step 5: pathway was built from the DB-stored text
    expect(insertPathwaySpy).toHaveBeenCalledOnce();
    const [pathwayInput] = insertPathwaySpy.mock.calls[0] as [
      { modules: unknown[] },
    ];
    expect(pathwayInput.modules.length).toBeGreaterThanOrEqual(1);
  });
});
