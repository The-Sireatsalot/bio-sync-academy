import { describe, expect, it } from "vitest";
import {
  MAX_RETRIEVAL_CHARS,
  formatKnowledgeForTutor,
  hashSourceContent,
  rankKnowledgeChunks,
} from "../lib/knowledgeBrain";

const row = (overrides: Partial<{
  id: string;
  fileId: string;
  sourceUnitId: string;
  sourceName: string;
  content: string;
  contentHash: string;
  pageStart: number | null;
  pageEnd: number | null;
  section: string | null;
  ingestionStatus: string;
}>) => ({
  id: "chunk-1",
  fileId: "file-1",
  sourceUnitId: "unit-1",
  sourceName: "lecture-notes.txt",
  content: "Beta blockers reduce heart rate and blood pressure.",
  contentHash: null,
  pageStart: 2,
  pageEnd: 2,
  section: "Cardiovascular medications",
  ingestionStatus: "ready",
  ...overrides,
});

describe("MAIA knowledge brain retrieval", () => {
  it("returns an explicit empty-library warning", () => {
    const result = rankKnowledgeChunks([]);
    expect(result.chunks).toEqual([]);
    expect(result.readySourceCount).toBe(0);
    expect(result.warnings).toContain("No indexed course material is available.");
  });

  it("does not retrieve failed or processing sources", () => {
    const result = rankKnowledgeChunks([
      row({ ingestionStatus: "failed", content: "A failed extraction must never be taught." }),
      row({ id: "processing", ingestionStatus: "processing", content: "Still processing." }),
    ], { query: "failed processing" });
    expect(result.chunks).toEqual([]);
    expect(result.readySourceCount).toBe(0);
  });

  it("honors exclusions and selected source IDs", () => {
    const result = rankKnowledgeChunks([
      row({ fileId: "included", sourceName: "included.txt", content: "Insulin lowers blood glucose." }),
      row({ id: "excluded", fileId: "excluded", sourceName: "excluded.txt", content: "Insulin increases blood glucose." }),
      row({ id: "other", fileId: "other", sourceName: "other.txt", content: "Insulin dosing review." }),
    ], { query: "insulin", fileIds: ["included", "excluded"], excludedFileIds: ["excluded"] });
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].fileId).toBe("included");
  });

  it("prioritizes syllabus material when requested", () => {
    const result = rankKnowledgeChunks([
      row({ id: "lecture", fileId: "lecture", sourceName: "lecture-notes.txt", content: "Exam objectives include cardiac assessment." }),
      row({ id: "syllabus", fileId: "syllabus", sourceName: "Course Syllabus.pdf", content: "Exam objectives include cardiac assessment." }),
    ], { query: "exam objectives", prioritizeSyllabus: true });
    expect(result.chunks[0].fileId).toBe("syllabus");
  });

  it("ranks a later page with matching passage text above a first page matching only by filename", () => {
    const result = rankKnowledgeChunks([
      row({
        id: "page-1",
        fileId: "cardio",
        sourceName: "CardioRespiratory Lecture.pdf",
        content: "Overview of the heart and circulation.",
        pageStart: 1,
        pageEnd: 1,
      }),
      row({
        id: "page-8",
        fileId: "cardio",
        sourceName: "CardioRespiratory Lecture.pdf",
        content: "Pulmonary embolism can cause sudden dyspnea and pleuritic chest pain.",
        pageStart: 8,
        pageEnd: 8,
      }),
    ], { query: "cardiorespiratory pulmonary embolism" });

    expect(result.chunks[0]).toMatchObject({
      id: "page-8",
      citation: { pageStart: 8 },
    });
  });

  it("deduplicates repeated content while keeping stable citation metadata", () => {
    const content = "Aspirin inhibits platelet aggregation.";
    const result = rankKnowledgeChunks([
      row({ id: "a", fileId: "one", content, contentHash: hashSourceContent(content), pageStart: 4 }),
      row({ id: "b", fileId: "two", content, contentHash: hashSourceContent(content), pageStart: 9 }),
    ], { query: "aspirin" });
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].citation).toMatchObject({
      fileId: "one",
      fileName: "lecture-notes.txt",
      pageStart: 4,
      pageEnd: 2,
      section: "Cardiovascular medications",
    });
  });

  it("bounds the retrieved material and includes source/page citations", () => {
    const result = rankKnowledgeChunks(
      Array.from({ length: 20 }, (_, index) => row({
        id: `chunk-${index}`,
        fileId: `file-${index}`,
        content: `Medication ${index} has a nursing consideration for safe administration. `.repeat(80),
        pageStart: index + 1,
        pageEnd: index + 1,
      })),
      { query: "medication nursing consideration", limit: 20 },
    );
    expect(result.chunks.length).toBeLessThanOrEqual(8);
    expect(result.chunks.reduce((sum, chunk) => sum + chunk.content.length, 0)).toBeLessThanOrEqual(MAX_RETRIEVAL_CHARS);
    expect(formatKnowledgeForTutor(result)).toContain("lecture-notes.txt");
    expect(formatKnowledgeForTutor(result)).toContain("page 1");
  });
});