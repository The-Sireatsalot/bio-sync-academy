import { Buffer } from "node:buffer";
import { RECRAFT_IMAGE_MODEL } from "../config";

const DEFAULT_RECRAFT_BASE_URL = "https://external.api.recraft.ai";

export type RecraftImageResponse = {
  data?: Array<{
    url?: string | null;
    b64_json?: string | null;
  }>;
};

export type RecraftImageClient = {
  images: {
    generate: (
      options: {
        model: string;
        prompt: string;
        size: "1024x1024";
      },
      requestOptions?: { signal?: AbortSignal },
    ) => Promise<RecraftImageResponse>;
  };
};

/**
 * Recraft returns a short-lived image URL for raster generations. The MAIA
 * boundary consumes the OpenAI-shaped `b64_json` field, so this adapter
 * downloads the provider result server-side and maps it without exposing the
 * provider URL to the browser or persisted chat history.
 */
export function createRecraftClient(): RecraftImageClient | null {
  const token = process.env.RECRAFT_API_TOKEN ?? process.env.RECRAFT_API_KEY;
  if (!token) return null;

  const baseURL = (process.env.RECRAFT_BASE_URL ?? DEFAULT_RECRAFT_BASE_URL).replace(/\/+$/, "");
  return {
    images: {
      generate: async (options, requestOptions = {}) => {
        const response = await fetch(`${baseURL}/v1/images/generations`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: options.prompt,
            model: RECRAFT_IMAGE_MODEL,
            size: options.size,
          }),
          signal: requestOptions.signal,
        });

        if (!response.ok) {
          throw new Error(`Recraft image provider failed with status ${response.status}.`);
        }

        const payload = await response.json() as RecraftImageResponse;
        const result = payload.data?.[0];
        if (result?.b64_json) return payload;
        if (!result?.url) throw new Error("Recraft image provider returned no image.");

        const imageResponse = await fetch(result.url, { signal: requestOptions.signal });
        if (!imageResponse.ok) {
          throw new Error(`Recraft image download failed with status ${imageResponse.status}.`);
        }
        const bytes = Buffer.from(await imageResponse.arrayBuffer());
        return {
          data: [{
            b64_json: bytes.toString("base64"),
            url: result.url,
          }],
        };
      },
    },
  };
}