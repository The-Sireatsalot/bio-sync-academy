import fs from "fs";
import {
  assetLabel,
  extractLocalAssetReferences,
  findGeneratedHtmlFiles,
  distDir,
} from "./published-assets.mjs";

const htmlFiles = findGeneratedHtmlFiles();

if (htmlFiles.length === 0) {
  console.error(`[published-assets] No generated HTML routes found in ${distDir}.`);
  process.exit(1);
}

const failures = [];
let checkedReferences = 0;

for (const htmlPath of htmlFiles) {
  const route = htmlPath.replace(`${distDir}/`, "").replace(/\/index\.html$/, "") || "/";
  const html = fs.readFileSync(htmlPath, "utf8");

  let references;
  try {
    references = extractLocalAssetReferences(html, htmlPath);
  } catch (error) {
    failures.push(`${route}: ${error.message}`);
    continue;
  }

  for (const asset of references) {
    checkedReferences++;
    if (!fs.existsSync(asset.filePath) || !fs.statSync(asset.filePath).isFile()) {
      failures.push(`${route}: missing ${assetLabel(asset)}`);
    }
  }
}

if (failures.length > 0) {
  console.error("[published-assets] Generated HTML references missing local assets:");
  for (const failure of failures) {
    console.error(`  - ${failure}`);
  }
  process.exit(1);
}

console.log(
  `[published-assets] Asset reference check passed: ${htmlFiles.length} HTML routes, ` +
    `${checkedReferences} local stylesheet/module-script references.`,
);