import { desc, eq } from "drizzle-orm";
import { db, modelInquiries, type ModelInquiry } from "@workspace/db";

export type ModelInquiryType = "school_quote" | "different_model";
export type ModelInquiryStatus = "new" | "replied" | "closed";
export type ModelInquiryNotificationStatus = "pending" | "sent" | "failed" | "skipped";

export interface ParsedModelInquiryInput {
  type: ModelInquiryType;
  submissionId: string;
  fields: Record<string, string | number | null>;
}

export class ModelInquiryValidationError extends Error {
  constructor() {
    super("Invalid model inquiry.");
    this.name = "ModelInquiryValidationError";
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const MODEL_VERSION_IDS = new Set([
  "small-no-stand",
  "life-size-no-stand",
  "life-size-engraved-stand",
]);
const PURCHASE_DOCUMENTS = new Set(["purchase_order", "invoice", "both", "neither"]);
const TAX_STATUSES = new Set(["yes", "no", "not_sure"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertKeys(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) {
    throw new ModelInquiryValidationError();
  }
}

function cleanText(value: unknown, maxLength: number, required = false): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new ModelInquiryValidationError();
    return null;
  }
  if (typeof value !== "string") throw new ModelInquiryValidationError();
  const text = value.trim();
  if ((required && !text) || text.length > maxLength || /[<>]/.test(text) || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) {
    throw new ModelInquiryValidationError();
  }
  return text || null;
}

function enumValue<T extends string>(value: unknown, allowed: Set<T>): T {
  if (typeof value !== "string" || !allowed.has(value as T)) {
    throw new ModelInquiryValidationError();
  }
  return value as T;
}

function emailValue(value: unknown): string {
  const email = cleanText(value, 254, true);
  if (!email || !EMAIL_PATTERN.test(email)) throw new ModelInquiryValidationError();
  return email;
}

function quantityValue(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 100) {
    throw new ModelInquiryValidationError();
  }
  return value;
}

function dateValue(value: unknown): string | null {
  const date = cleanText(value, 10);
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new ModelInquiryValidationError();
  }
  return date;
}

export function parseModelInquiryInput(value: unknown): ParsedModelInquiryInput {
  if (!isRecord(value)) throw new ModelInquiryValidationError();
  const submissionId = cleanText(value.submissionId, 36, true);
  if (!submissionId || !UUID_PATTERN.test(submissionId)) throw new ModelInquiryValidationError();

  if (value.type === "school_quote") {
    assertKeys(value, [
      "type", "submissionId", "name", "organization", "role", "email", "phone",
      "modelVersion", "quantity", "neededBy", "purchaseDocument", "taxExempt", "notes", "website",
    ]);
    const modelVersion = cleanText(value.modelVersion, 64, true);
    if (!modelVersion || !MODEL_VERSION_IDS.has(modelVersion)) throw new ModelInquiryValidationError();
    return {
      type: "school_quote",
      submissionId,
      fields: {
        name: cleanText(value.name, 120, true)!,
        organization: cleanText(value.organization, 160, true)!,
        role: cleanText(value.role, 120, true)!,
        email: emailValue(value.email),
        phone: cleanText(value.phone, 60),
        modelVersion,
        quantity: quantityValue(value.quantity),
        neededBy: dateValue(value.neededBy),
        purchaseDocument: enumValue(value.purchaseDocument, PURCHASE_DOCUMENTS),
        taxExempt: enumValue(value.taxExempt, TAX_STATUSES),
        notes: cleanText(value.notes, 2000),
      },
    };
  }

  if (value.type === "different_model") {
    assertKeys(value, [
      "type", "submissionId", "name", "organization", "email", "requestedAnatomy",
      "teachingUse", "quantity", "notes", "website",
    ]);
    return {
      type: "different_model",
      submissionId,
      fields: {
        name: cleanText(value.name, 120, true)!,
        organization: cleanText(value.organization, 160),
        email: emailValue(value.email),
        requestedAnatomy: cleanText(value.requestedAnatomy, 240, true)!,
        teachingUse: cleanText(value.teachingUse, 500, true)!,
        quantity: quantityValue(value.quantity),
        notes: cleanText(value.notes, 2000),
      },
    };
  }

  throw new ModelInquiryValidationError();
}

export async function createModelInquiry(input: ParsedModelInquiryInput): Promise<{ inquiry: ModelInquiry; created: boolean }> {
  const [created] = await db.insert(modelInquiries)
    .values({
      submissionId: input.submissionId,
      type: input.type,
      fields: input.fields,
    })
    .onConflictDoNothing({ target: modelInquiries.submissionId })
    .returning();
  if (created) return { inquiry: created, created: true };

  const [existing] = await db.select()
    .from(modelInquiries)
    .where(eq(modelInquiries.submissionId, input.submissionId))
    .limit(1);
  if (!existing) throw new Error("Model inquiry idempotency record was not found.");
  return { inquiry: existing, created: false };
}

export async function updateModelInquiryNotification(
  id: string,
  status: ModelInquiryNotificationStatus,
): Promise<void> {
  await db.update(modelInquiries)
    .set({
      notificationStatus: status,
      notificationSentAt: status === "sent" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(modelInquiries.id, id));
}

export async function listModelInquiries(): Promise<ModelInquiry[]> {
  return db.select()
    .from(modelInquiries)
    .orderBy(desc(modelInquiries.createdAt))
    .limit(250);
}

export async function updateModelInquiryStatus(
  id: string,
  status: ModelInquiryStatus,
): Promise<ModelInquiry | null> {
  const [inquiry] = await db.update(modelInquiries)
    .set({ status, updatedAt: new Date() })
    .where(eq(modelInquiries.id, id))
    .returning();
  return inquiry ?? null;
}
