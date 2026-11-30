import { runInvoiceCreditAuditOnce } from "../src/lib/invoiceCreditAuditRuntime";
import { readFile } from "node:fs/promises";
import type { AuditSnapshot } from "../src/lib/invoiceCreditAudit";

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== "--snapshot")) {
    throw new Error("Usage: audit:invoice-credits [--snapshot /path/to/read-only-snapshot.json]");
  }
  const snapshot: AuditSnapshot | undefined = args.length
    ? JSON.parse(await readFile(args[1], "utf8")) : undefined;
  if (snapshot && (!Array.isArray(snapshot.users) || !Array.isArray(snapshot.grants) || !Array.isArray(snapshot.ledger))) {
    throw new Error("Invalid read-only database snapshot");
  }
  await runInvoiceCreditAuditOnce(snapshot);
}

main().catch((error) => {
  console.error(JSON.stringify({
    event: "invoice_credit_audit_failed",
    readOnly: true,
    error: error instanceof Error ? error.message : String(error),
  }, null, 2));
  process.exitCode = 1;
});
