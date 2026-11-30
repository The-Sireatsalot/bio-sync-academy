import { RECRAFT_IMAGE_MODEL } from "@workspace/integrations-openai-ai-server/config";

const MAX_PROMPT_LENGTH = 500;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

type ImageClient = {
  images: {
    generate: (
      options: {
        model: string;
        prompt: string;
        size: "1024x1024";
      },
      requestOptions?: { signal?: AbortSignal },
    ) => Promise<{ data?: Array<{ b64_json?: string | null }> }>;
  };
};

export function buildIllustrationPrompt(
  request: string,
  evidence: string,
): string {
  const studentRequest = request.trim().slice(0, MAX_PROMPT_LENGTH);
  const sourceEvidence = evidence.trim().slice(0, 4_000);
  return [
    "Create a clear, calm educational illustration for a nursing student.",
    "Use only clinically accurate, non-graphic visual language. Do not include readable text, logos, or unsupported claims in the image.",
    "This is an illustration, not a diagnostic or treatment recommendation.",
    `Student request: ${studentRequest}`,
    sourceEvidence ? `Verified course evidence for context:\n${sourceEvidence}` : "",
  ].filter(Boolean).join("\n\n");
}

export async function generateIllustrationDataUrl(
  client: ImageClient,
  prompt: string,
  signal: AbortSignal,
): Promise<string> {
  const result = await client.images.generate({
    model: RECRAFT_IMAGE_MODEL,
    prompt,
    size: "1024x1024",
  }, { signal });
  const base64 = result.data?.[0]?.b64_json ?? "";
  if (!base64) throw new Error("The illustration provider returned no image.");
  const imageBytes = Math.floor((base64.length * 3) / 4);
  if (imageBytes > MAX_IMAGE_BYTES) {
    throw new Error("The illustration was larger than the safe display limit.");
  }
  return `data:image/png;base64,${base64}`;
}

export const MAIA_ILLUSTRATION_TIMEOUT_MS = 20_000;