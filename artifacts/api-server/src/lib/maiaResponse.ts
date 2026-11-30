import { createHash, randomUUID } from "node:crypto";
import type { Response } from "express";
import {
  maiaBlockSchema,
  maiaSourceRefSchema,
  type MaiaBlock,
  type MaiaCoach,
  type MaiaSourceRef,
  type MaiaStreamEvent,
} from "@workspace/api-zod/maia";

export const MAIA_BLOCK_START = "[[MAIA_BLOCK]]";
export const MAIA_BLOCK_END = "[[/MAIA_BLOCK]]";
export const INVALID_BLOCK_FALLBACK =
  "I left out a learning resource that could not be verified safely. The explanation above is still available.";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stableBlockId(raw: unknown, index: number): string {
  const kind = isRecord(raw) && typeof raw.kind === "string" ? raw.kind : "resource";
  const digest = createHash("sha256")
    .update(`${kind}:${index}:${JSON.stringify(raw)}`)
    .digest("hex")
    .slice(0, 24);
  return `maia-${kind}-${digest}`;
}

function safeSourceRefs(value: unknown, available: MaiaSourceRef[]): MaiaSourceRef[] {
  if (!Array.isArray(value)) return available.slice(0, 8);
  const allowed = new Map(available.map((ref) => [ref.id, ref]));
  return value
    .filter((ref) => maiaSourceRefSchema.safeParse(ref).success)
    .map((ref) => allowed.get(
      isRecord(ref) && typeof ref.id === "string" ? ref.id : "",
    ))
    .filter((ref): ref is MaiaSourceRef => Boolean(ref))
    .slice(0, 8);
}

function diagramAltText(raw: RecordValue): string {
  if (typeof raw.altText === "string" && raw.altText.trim()) return raw.altText;
  const title = typeof raw.title === "string" ? raw.title : "Visual explanation";
  const nodes = Array.isArray(raw.nodes)
    ? raw.nodes
      .slice(0, 8)
      .flatMap((node) => isRecord(node) && typeof node.label === "string" ? [node.label] : [])
    : [];
  return `${title}. ${nodes.length ? `Key points: ${nodes.join(", ")}.` : "See the listed relationships."}`;
}
/**
 * Adds server-owned identity/state and rejects anything outside the shared
 * contract. Model-supplied source references are restricted to retrieved refs.
 */
export function normalizeMaiaBlock(
  raw: unknown,
  index: number,
  availableSourceRefs: MaiaSourceRef[] = [],
): { block: MaiaBlock } | { error: string } {
  if (!isRecord(raw) || typeof raw.kind !== "string") {
    return { error: "Resource block must be an object with a supported kind." };
  }
  const candidate = {
    ...raw,
    version: 1,
    id: typeof raw.id === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(raw.id)
      ? raw.id
      : stableBlockId(raw, index),
    state: "ready",
    ...(raw.kind === "diagram"
      ? {
        diagramType: raw.diagramType ?? "flowchart",
        layout: raw.layout ?? "flow",
        altText: diagramAltText(raw),
      }
      : {}),
    ...(raw.kind === "illustration"
      ? {
        attributionLabel: "AI-generated illustration",
        retryable: raw.retryable === true,
      }
      : {}),
    sourceRefs: safeSourceRefs(raw.sourceRefs, availableSourceRefs),
  };
  const parsed = maiaBlockSchema.safeParse(candidate);
  return parsed.success
    ? { block: parsed.data as MaiaBlock }
    : { error: "Resource block did not match the safe MAIA contract." };
}

export function parseMaiaBlockMarker(
  json: string,
  index: number,
  availableSourceRefs: MaiaSourceRef[] = [],
): { block: MaiaBlock } | { error: string } {
  try {
    return normalizeMaiaBlock(JSON.parse(json), index, availableSourceRefs);
  } catch {
    return { error: "Resource block contained malformed JSON." };
  }
}

export type MaiaMixedStreamParserOptions = {
  onText: (text: string) => void;
  onBlock: (block: MaiaBlock) => void;
  onInvalidBlock: (message: string) => void;
  sourceRefs?: MaiaSourceRef[];
};

export type MaiaCompletionResult = {
  content: string;
  blocks: MaiaBlock[];
  citations: MaiaSourceRef[];
};

/**
 * Keeps normal markdown incremental while holding only complete resource
 * markers for validation. Invalid markers never reach the browser.
 */
export class MaiaMixedStreamParser {
  private buffer = "";
  private blockIndex = 0;
  private readonly options: MaiaMixedStreamParserOptions;

  constructor(options: MaiaMixedStreamParserOptions) {
    this.options = options;
  }

  push(content: string): void {
    this.buffer += content;
    this.drain(false);
  }

  finish(): void {
    this.drain(true);
  }

  private drain(flush: boolean): void {
    while (this.buffer.length > 0) {
      const start = this.buffer.indexOf(MAIA_BLOCK_START);
      if (start < 0) {
        if (flush) {
          this.emitText(this.buffer);
          this.buffer = "";
        } else {
          const keep = Math.max(0, MAIA_BLOCK_START.length - 1);
          const emitLength = Math.max(0, this.buffer.length - keep);
          if (emitLength > 0) {
            this.emitText(this.buffer.slice(0, emitLength));
            this.buffer = this.buffer.slice(emitLength);
          }
        }
        return;
      }

      if (start > 0) {
        this.emitText(this.buffer.slice(0, start));
        this.buffer = this.buffer.slice(start);
        continue;
      }

      const end = this.buffer.indexOf(MAIA_BLOCK_END, MAIA_BLOCK_START.length);
      if (end < 0) {
        if (flush) {
          this.options.onInvalidBlock("Resource block was interrupted before it closed.");
          this.buffer = "";
        }
        return;
      }

      const json = this.buffer.slice(MAIA_BLOCK_START.length, end).trim();
      this.buffer = this.buffer.slice(end + MAIA_BLOCK_END.length);
      const parsed = parseMaiaBlockMarker(json, this.blockIndex, this.options.sourceRefs);
      this.blockIndex += 1;
      if ("block" in parsed) this.options.onBlock(parsed.block);
      else this.options.onInvalidBlock(parsed.error);
    }
  }

  private emitText(text: string): void {
    if (text) this.options.onText(text);
  }
}

export function writeMaiaEvent(res: Response, event: MaiaStreamEvent): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

export function writeLegacyMaiaEvent(
  res: Response,
  event: { content?: string; error?: string },
): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

export async function streamMaiaCompletion(
  stream: AsyncIterable<{ choices: Array<{ delta?: { content?: string | null } }> }>,
  res: Response,
  sourceRefs: MaiaSourceRef[] = [],
  coach?: MaiaCoach,
  onComplete?: (result: MaiaCompletionResult) => void | Promise<void>,
): Promise<void> {
  const messageId = randomUUID();
  const blockIds: string[] = [];
  const blocks: MaiaBlock[] = [];
  let resultContent = "";
  let emittedText = false;
  let emittedBlock = false;

  writeMaiaEvent(res, { type: "start", version: 1, messageId });
  for (const citation of sourceRefs.slice(0, 8)) {
    writeMaiaEvent(res, { type: "citation", version: 1, citation });
  }
  if (coach) writeMaiaEvent(res, { type: "coach", version: 1, coach });

  const parser = new MaiaMixedStreamParser({
    sourceRefs,
    onText: (content) => {
      emittedText = true;
      // The parser provides the canonical, marker-free content that is also
      // sent to the browser. Keep a copy so completed exchanges can be saved
      // without trusting client-provided history.
      resultContent += content;
      for (let offset = 0; offset < content.length; offset += 4_000) {
        const delta = content.slice(offset, offset + 4_000);
        writeMaiaEvent(res, { type: "text_delta", version: 1, content: delta });
        writeLegacyMaiaEvent(res, { content: delta });
      }
    },
    onBlock: (block) => {
      emittedBlock = true;
      blockIds.push(block.id);
      blocks.push(block);
      writeMaiaEvent(res, { type: "block", version: 1, block });
    },
    onInvalidBlock: (message) => {
      writeMaiaEvent(res, {
        type: "error",
        version: 1,
        code: "invalid_block",
        message,
        fatal: false,
        retryable: false,
      });
      emittedText = true;
      writeMaiaEvent(res, { type: "text_delta", version: 1, content: INVALID_BLOCK_FALLBACK });
      writeLegacyMaiaEvent(res, { content: INVALID_BLOCK_FALLBACK });
    },
  });

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) parser.push(content);
  }
  parser.finish();

  if (!emittedText && !emittedBlock) {
    const fallback = "MAIA did not return a response. Please try again.";
    writeMaiaEvent(res, {
      type: "error",
      version: 1,
      code: "empty_response",
      message: fallback,
      fatal: false,
      retryable: true,
    });
    writeMaiaEvent(res, { type: "text_delta", version: 1, content: fallback });
    writeLegacyMaiaEvent(res, { content: fallback });
    resultContent = fallback;
  }

  if (onComplete) {
    await onComplete({
      content: resultContent,
      blocks,
      citations: sourceRefs.slice(0, 8),
    });
  }
  writeMaiaEvent(res, { type: "complete", version: 1, messageId, blockIds });
  res.write("data: [DONE]\n\n");
  res.end();
}

export function writeMaiaStreamError(res: Response, message: string): void {
  writeMaiaEvent(res, {
    type: "error",
    version: 1,
    code: "stream_failed",
    message,
    fatal: true,
    retryable: true,
  });
  writeLegacyMaiaEvent(res, { error: message });
  res.write("data: [DONE]\n\n");
  res.end();
}

export function writeMaiaFallback(
  res: Response,
  message: string,
  code: string,
  retryable: boolean,
  coach?: MaiaCoach,
): void {
  const messageId = randomUUID();
  writeMaiaEvent(res, { type: "start", version: 1, messageId });
  if (coach) writeMaiaEvent(res, { type: "coach", version: 1, coach });
  writeMaiaEvent(res, {
    type: "error",
    version: 1,
    code: code.replace(/[^a-z0-9_]/g, "_").slice(0, 64) || "maia_unavailable",
    message,
    fatal: false,
    retryable,
  });
  writeMaiaEvent(res, { type: "text_delta", version: 1, content: message });
  writeLegacyMaiaEvent(res, { content: message });
  writeMaiaEvent(res, { type: "complete", version: 1, messageId, blockIds: [] });
  res.write("data: [DONE]\n\n");
  res.end();
}
