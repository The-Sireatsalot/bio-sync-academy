import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const workspaceRoot = resolve(import.meta.dirname, "..");
const sharedPath = resolve(workspaceRoot, "lib/admin-config/src/index.ts");
const serverPath = resolve(workspaceRoot, "artifacts/api-server/src/lib/admin.ts");
const clientPath = resolve(workspaceRoot, "artifacts/bio-sync-academy/src/lib/admin.ts");

const sharedSource = readFileSync(sharedPath, "utf8");
const sharedListMatch = sharedSource.match(
  /export const ADMIN_EMAILS = \[([\s\S]*?)\] as const;/,
);
const sharedEmails = sharedListMatch
  ? [...sharedListMatch[1].matchAll(/"([^"]+)"/g)].map(match => match[1])
  : [];

if (sharedEmails.length === 0) {
  throw new Error(`Admin allowlist is missing or empty: ${sharedPath}`);
}

for (const [label, filePath] of [
  ["server", serverPath],
  ["client", clientPath],
]) {
  const source = readFileSync(filePath, "utf8");
  const importsSharedConfig = source.includes('from "@workspace/admin-config"');
  const exportsAdminEmails = /export\s*\{[\s\S]*\bADMIN_EMAILS\b[\s\S]*\}/.test(source);
  const declaresLocalList = /(?:export\s+)?const\s+ADMIN_EMAILS\s*=\s*\[/.test(source);

  if (!importsSharedConfig || !exportsAdminEmails || declaresLocalList) {
    throw new Error(
      [
        `Admin allowlist mismatch detected in the ${label} representation.`,
        `Expected ${filePath} to re-export ADMIN_EMAILS from @workspace/admin-config.`,
        `Shared values: ${JSON.stringify(sharedEmails)}`,
      ].join("\n"),
    );
  }
}

console.info(
  `Admin allowlists are synchronized (${sharedEmails.length} shared addresses).`,
);