import {
  assetLabel,
  extractLocalAssetReferences,
} from "./published-assets.mjs";

const rawBaseUrl =
  process.argv.slice(2).find((argument) => argument !== "--") ||
  process.env.PUBLISHED_URL;

if (!rawBaseUrl) {
  console.error(
    "[published-smoke] Provide the published URL as the first argument or PUBLISHED_URL.",
  );
  process.exit(1);
}

const baseUrl = new URL(rawBaseUrl);
if (!/^https?:$/.test(baseUrl.protocol)) {
  console.error(`[published-smoke] Expected an http(s) URL, received ${baseUrl.href}.`);
  process.exit(1);
}

async function fetchResponse(url) {
  try {
    return await fetch(url, { redirect: "follow" });
  } catch (error) {
    throw new Error(`${url.href}: request failed (${error.message})`);
  }
}

function assertSuccessful(response, label) {
  if (!response.ok) {
    throw new Error(`${label}: expected a successful response, received ${response.status}`);
  }
}

function assertContentType(response, label, pattern) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!pattern.test(contentType)) {
    throw new Error(
      `${label}: expected content-type ${pattern}, received "${contentType || "missing"}"`,
    );
  }
}

const rootUrl = new URL("/", baseUrl);
const rootResponse = await fetchResponse(rootUrl);
assertSuccessful(rootResponse, rootUrl.href);
assertContentType(rootResponse, rootUrl.href, /text\/html/i);

const rootHtml = await rootResponse.text();
if (!/<div\b[^>]*id=["']root["']/i.test(rootHtml)) {
  throw new Error(`${rootUrl.href}: response does not contain the application root`);
}

const references = extractLocalAssetReferences(rootHtml, "/index.html");
if (!references.some(({ kind }) => kind === "stylesheet")) {
  throw new Error(`${rootUrl.href}: no local stylesheet reference found`);
}
if (!references.some(({ kind }) => kind === "module script")) {
  throw new Error(`${rootUrl.href}: no local module script reference found`);
}

for (const asset of references) {
  const assetUrl = new URL(asset.reference, rootUrl);
  const response = await fetchResponse(assetUrl);
  const label = `${assetLabel(asset)} (${assetUrl.href})`;
  assertSuccessful(response, label);
  assertContentType(
    response,
    label,
    asset.kind === "stylesheet" ? /text\/css/i : /(javascript|ecmascript)/i,
  );

  const body = await response.text();
  if (!body.trim() || /<html\b|<!doctype\s+html/i.test(body.slice(0, 512))) {
    throw new Error(`${label}: response is empty or contains HTML instead of asset content`);
  }
}

console.log(
  `[published-smoke] Passed: homepage HTML, ${references.length} local stylesheet/module-script assets.`,
);