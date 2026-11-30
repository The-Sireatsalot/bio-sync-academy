import { describe, expect, it } from "vitest";
import {
  INVALID_BLOCK_FALLBACK,
  MaiaMixedStreamParser,
  normalizeMaiaBlock,
  streamMaiaCompletion,
} from "../lib/maiaResponse";
import { buildStudyCoach } from "../lib/studyCoach";

const sourceRef = {
  id: "chunk-1",
  label: "cardiac-notes.pdf",
  fileId: "file-1",
  sourceUnitId: "unit-1",
  pageStart: 4,
  pageEnd: 4,
  section: "Beta blockers",
};

function fakeResponse() {
  const writes: string[] = [];
  return {
    writes,
    response: {
      write: (value: string) => {
        writes.push(value);
        return true;
      },
      end: () => undefined,
    } as any,
  };
}

async function* chunks(values: string[]) {
  for (const value of values) {
    yield { choices: [{ delta: { content: value } }] };
  }
}

async function* chunksWithUsage() {
  yield { choices: [{ delta: { content: "A streamed answer." } }] };
  yield {
    choices: [],
    usage: { prompt_tokens: 17, completion_tokens: 8, total_tokens: 25 },
  };
}

describe("MAIA typed response contract", () => {
  it("validates blocks, attaches retrieved citations, and creates stable IDs", () => {
    const raw = {
      kind: "flashcard",
      front: "What do beta blockers reduce?",
      back: "Heart rate and blood pressure.",
    };
    const first = normalizeMaiaBlock(raw, 0, [sourceRef]);
    const second = normalizeMaiaBlock(raw, 0, [sourceRef]);

    expect(first).toEqual(second);
    expect(first).toMatchObject({
      block: {
        kind: "flashcard",
        state: "ready",
        sourceRefs: [sourceRef],
      },
    });
    expect((first as any).block.id).toMatch(/^maia-flashcard-/);
  });

  it("rejects unsafe or structurally invalid resources", () => {
    expect(normalizeMaiaBlock({
      kind: "flashcard",
      front: "<script>alert(1)</script>",
      back: "unsafe",
    }, 0)).toEqual({ error: "Resource block did not match the safe MAIA contract." });
    expect(normalizeMaiaBlock({
      kind: "quiz",
      prompt: "Pick one",
      options: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
      correctOptionId: "missing",
    }, 0)).toEqual({ error: "Resource block did not match the safe MAIA contract." });
  });

  it("keeps markdown incremental and emits multiple block types in model order", () => {
    const text: string[] = [];
    const blocks: string[] = [];
    const errors: string[] = [];
    const parser = new MaiaMixedStreamParser({
      sourceRefs: [sourceRef],
      onText: (value) => text.push(value),
      onBlock: (block) => blocks.push(block.kind),
      onInvalidBlock: (message) => errors.push(message),
    });

    parser.push("Teaching first. [[MAIA_");
    parser.push("BLOCK]]{\"kind\":\"flashcard\",\"front\":\"Front\",\"back\":\"Back\"}[[/MAIA_BLOCK]]");
    parser.push(" Then a table. [[MAIA_BLOCK]]{\"kind\":\"table\",\"columns\":[{\"id\":\"c\",\"label\":\"Column\"}],\"rows\":[{\"id\":\"r\",\"cells\":[\"Value\"]}]}[[/MAIA_BLOCK]]");
    parser.finish();

    expect(text.join("")).toBe("Teaching first.  Then a table. ");
    expect(blocks).toEqual(["flashcard", "table"]);
    expect(errors).toEqual([]);
  });

  it("converts malformed and interrupted blocks to a safe fallback", () => {
    const text: string[] = [];
    const errors: string[] = [];
    const parser = new MaiaMixedStreamParser({
      onText: (value) => text.push(value),
      onBlock: () => undefined,
      onInvalidBlock: (message) => errors.push(message),
    });

    parser.push("[[MAIA_BLOCK]]{\"kind\":\"flashcard\",\"front\":\"missing back\"}[[/MAIA_BLOCK]]");
    parser.push("[[MAIA_BLOCK]]{\"kind\":\"flashcard\"");
    parser.finish();

    expect(errors).toHaveLength(2);
    expect(text).toEqual([]);

    const response = fakeResponse();
    return streamMaiaCompletion(chunks([
      "[[MAIA_BLOCK]]{\"kind\":\"flashcard\",\"front\":\"missing back\"}[[/MAIA_BLOCK]]",
    ]), response.response).then(() => {
      const payload = response.writes.join("");
      expect(payload).toContain("invalid_block");
      expect(payload).toContain(INVALID_BLOCK_FALLBACK);
      expect(payload).toContain('"type":"complete"');
      expect(payload).toContain("data: [DONE]");
    });
  });

  it("emits citations before content and only one completion event", async () => {
    const response = fakeResponse();
    await streamMaiaCompletion(chunks([
      "A plain answer.",
      "[[MAIA_BLOCK]]{\"kind\":\"flashcard\",\"front\":\"Front\",\"back\":\"Back\"}[[/MAIA_BLOCK]]",
    ]), response.response, [sourceRef]);

    const events = response.writes
      .filter((write) => write.startsWith("data: {"))
      .map((write) => JSON.parse(write.slice(6)));
    expect(events.filter((event) => event.type).map((event) => event.type)).toEqual([
      "start", "citation", "text_delta", "text_delta", "block", "complete",
    ]);
    expect(events.at(-1)).toMatchObject({ type: "complete", blockIds: [expect.any(String)] });
  });

  it("keeps the browser stream unchanged when provider usage chunks are included", async () => {
    const beforeUsage = fakeResponse();
    const withUsage = fakeResponse();
    await streamMaiaCompletion(chunks(["A streamed answer."]), beforeUsage.response);
    await streamMaiaCompletion(chunksWithUsage(), withUsage.response);

    const beforePayload = beforeUsage.writes.join("").replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
      "<message-id>",
    );
    const payload = withUsage.writes.join("").replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
      "<message-id>",
    );
    expect(payload).toBe(beforePayload);
    expect(payload).not.toContain("prompt_tokens");
    expect(payload).not.toContain("completion_tokens");
    expect(payload).not.toContain("total_tokens");
  });

  it("emits the typed coach state before streamed teaching content", async () => {
    const response = fakeResponse();
    const coach = buildStudyCoach({
      message: "Prepare for my exam on Wednesday",
      now: new Date("2026-09-08T12:00:00.000Z"),
      readySourceCount: 2,
      sourceLabels: ["cardiac-notes.pdf"],
    });
    await streamMaiaCompletion(chunks(["Here is your next step."]), response.response, [], coach);

    const events = response.writes
      .filter((write) => write.startsWith("data: {"))
      .map((write) => JSON.parse(write.slice(6)));
    const typedEvents = events.filter((event) => event.type);
    expect(typedEvents[0].type).toBe("start");
    expect(typedEvents[1].type).toBe("coach");
    expect(typedEvents.slice(2, -1).every((event) => event.type === "text_delta")).toBe(true);
    expect(typedEvents.at(-1)?.type).toBe("complete");
    expect(events.find((event) => event.type === "coach")?.coach).toMatchObject({
      intent: "exam_preparation",
      currentStepId: "map-priorities",
      sourceMode: "course",
    });
  });
});