import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Storage, type File } from "@google-cloud/storage";
import path from "node:path";

const SIDECAR = "http://127.0.0.1:1106";
const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${SIDECAR}/token`,
    type: "external_account",
    credential_source: {
      url: `${SIDECAR}/credential`,
      format: { type: "json", subject_token_field_name: "access_token" },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

function privateDir(): string {
  const value = process.env.PRIVATE_OBJECT_DIR;
  if (!value) throw new Error("Private object storage is not configured");
  return value.replace(/\/+$/, "");
}

function parsePath(value: string): { bucket: string; name: string } {
  const parts = value.replace(/^\/+/, "").split("/");
  if (parts.length < 2 || !parts[0] || !parts.slice(1).join("/")) throw new Error("Invalid object path");
  return { bucket: parts[0], name: parts.slice(1).join("/") };
}

function signUrl(input: { bucket: string; name: string; method: "PUT" | "GET"; ttlSeconds: number }) {
  return fetch(`${SIDECAR}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: input.bucket,
      object_name: input.name,
      method: input.method,
      expires_at: new Date(Date.now() + input.ttlSeconds * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  }).then(async (response) => {
    if (!response.ok) throw new Error(`Object storage signing failed (${response.status})`);
    const body = await response.json() as { signed_url?: string };
    if (!body.signed_url) throw new Error("Object storage did not return a signed URL");
    return body.signed_url;
  });
}

export function createDocumentObjectPath(userId: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 12);
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `/objects/files/${safeUserId}/${randomUUID()}${ext}`;
}

export function getDocumentObjectFile(objectPath: string): File {
  if (!objectPath.startsWith("/objects/files/")) throw new Error("Invalid document object path");
  const relative = objectPath.slice("/objects/".length);
  const parsed = parsePath(`${privateDir()}/${relative}`);
  return storage.bucket(parsed.bucket).file(parsed.name);
}

export async function requestDocumentUpload(objectPath: string): Promise<string> {
  const relative = objectPath.slice("/objects/".length);
  const parsed = parsePath(`${privateDir()}/${relative}`);
  return signUrl({ bucket: parsed.bucket, name: parsed.name, method: "PUT", ttlSeconds: 30 * 60 });
}

export async function objectExists(objectPath: string): Promise<{ exists: boolean; size: number | null }> {
  const file = getDocumentObjectFile(objectPath);
  const [exists] = await file.exists();
  if (!exists) return { exists: false, size: null };
  const [metadata] = await file.getMetadata();
  return { exists: true, size: metadata.size ? Number(metadata.size) : null };
}

export async function downloadDocumentObject(objectPath: string, destination: string): Promise<void> {
  const file = getDocumentObjectFile(objectPath);
  const [exists] = await file.exists();
  if (!exists) throw new Error("Document object not found");
  await pipeline(file.createReadStream(), createWriteStream(destination));
}

export async function deleteDocumentObject(objectPath: string | null | undefined): Promise<void> {
  if (!objectPath?.startsWith("/objects/files/")) return;
  await getDocumentObjectFile(objectPath).delete({ ignoreNotFound: true });
}

export async function getDocumentDownloadUrl(objectPath: string): Promise<string> {
  const relative = objectPath.slice("/objects/".length);
  const parsed = parsePath(`${privateDir()}/${relative}`);
  return signUrl({ bucket: parsed.bucket, name: parsed.name, method: "GET", ttlSeconds: 10 * 60 });
}