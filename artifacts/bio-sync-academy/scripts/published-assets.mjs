import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const distDir = path.resolve(__dirname, "..", "dist", "public");

function parseAttributes(tag) {
  const attributes = {};
  const attributePattern = /([:\w-]+)\s*=\s*["']([^"']*)["']/g;
  for (const match of tag.matchAll(attributePattern)) {
    attributes[match[1].toLowerCase()] = match[2];
  }
  return attributes;
}

export function findGeneratedHtmlFiles() {
  const files = [];

  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(entryPath);
      } else if (entry.isFile() && entry.name === "index.html") {
        files.push(entryPath);
      }
    }
  }

  if (fs.existsSync(distDir)) {
    visit(distDir);
  }

  return files.sort();
}

function isExternalReference(reference) {
  if (reference.startsWith("//")) {
    return true;
  }

  try {
    return new URL(reference, "https://published-assets.invalid").origin !==
      "https://published-assets.invalid";
  } catch {
    return true;
  }
}

export function extractLocalAssetReferences(html, htmlPath) {
  const references = [];

  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attributes = parseAttributes(match[0]);
    const rel = (attributes.rel ?? "").toLowerCase().split(/\s+/);
    if (rel.includes("stylesheet") && attributes.href && !isExternalReference(attributes.href)) {
      references.push({ kind: "stylesheet", reference: attributes.href });
    }
  }

  for (const match of html.matchAll(/<script\b[^>]*>/gi)) {
    const attributes = parseAttributes(match[0]);
    if (
      (attributes.type ?? "").toLowerCase() === "module" &&
      attributes.src &&
      !isExternalReference(attributes.src)
    ) {
      references.push({ kind: "module script", reference: attributes.src });
    }
  }

  return references.map((asset) => ({
    ...asset,
    filePath: resolveLocalAssetPath(asset.reference, htmlPath),
  }));
}

export function resolveLocalAssetPath(reference, htmlPath) {
  const htmlRelativePath = path.relative(distDir, htmlPath);
  const baseUrl = `https://published-assets.invalid/${htmlRelativePath}`;
  const parsed = new URL(reference, baseUrl);
  const pathname = decodeURIComponent(parsed.pathname);
  const filePath = pathname.startsWith("/")
    ? path.resolve(distDir, `.${pathname}`)
    : path.resolve(path.dirname(htmlPath), pathname);
  const normalizedDistDir = `${path.resolve(distDir)}${path.sep}`;

  if (filePath !== path.resolve(distDir) && !filePath.startsWith(normalizedDistDir)) {
    throw new Error(`reference resolves outside the published directory: ${reference}`);
  }

  return filePath;
}

export function assetLabel({ kind, reference }) {
  return `${kind} ${reference}`;
}