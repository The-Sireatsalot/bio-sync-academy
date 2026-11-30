import type OpenAI from "openai";
import type { RecraftImageClient } from "@workspace/integrations-openai-ai-server";
import { OPENAI_TEXT_MODEL } from "@workspace/integrations-openai-ai-server/config";
import { logger } from "./logger";

export { OPENAI_TEXT_MODEL };

/**
 * The provider package is imported lazily so an unconfigured deployment keeps
 * the existing deterministic fallbacks instead of crashing during route load.
 */
export async function getTextClient(): Promise<OpenAI | null> {
  try {
    const mod = await import("@workspace/integrations-openai-ai-server");
    return mod.openai;
  } catch (error: any) {
    logger.warn({ err: error?.message }, "Replit-managed OpenAI text provider unavailable");
    return null;
  }
}

export async function getRecraftImageClient(): Promise<RecraftImageClient | null> {
  try {
    const mod = await import("@workspace/integrations-openai-ai-server/recraft");
    return mod.createRecraftClient();
  } catch (error: any) {
    logger.warn({ err: error?.message }, "Recraft image provider unavailable");
    return null;
  }
}

/**
 * A text model may return valid JSON inside a markdown fence or after a short
 * preamble. Extract only the first complete JSON object/array before
 * feature-level validation; never silently coerce malformed output.
 */
export function parseStructuredJson<T>(value: string | null | undefined): T {
  const text = (value ?? "").trim();
  const candidates = new Set<string>([
    text,
    text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim(),
  ]);
  const firstObject = text.indexOf("{");
  const lastObject = text.lastIndexOf("}");
  if (firstObject >= 0 && lastObject > firstObject) {
    candidates.add(text.slice(firstObject, lastObject + 1));
  }
  const firstArray = text.indexOf("[");
  const lastArray = text.lastIndexOf("]");
  if (firstArray >= 0 && lastArray > firstArray) {
    candidates.add(text.slice(firstArray, lastArray + 1));
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // Try the next provider-compatible representation.
    }
  }
  throw new Error("The text provider returned malformed structured output.");
}