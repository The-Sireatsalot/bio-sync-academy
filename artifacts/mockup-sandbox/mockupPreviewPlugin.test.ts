import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResolvedConfig } from "vite";
import { mockupPreviewPlugin } from "./mockupPreviewPlugin";

test("discovers nested TSX previews while excluding private and hidden files", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mockup-discovery-"));
  try {
    const files = [
      "Visible.tsx", "nested/Nested.tsx", "_Private.tsx",
      "_private/Hidden.tsx", "nested/_Private.tsx", ".hidden/Hidden.tsx",
      ".Hidden.tsx", "NotTsx.ts",
    ];
    for (const file of files) {
      const absolute = path.join(root, "src/components/mockups", file);
      await mkdir(path.dirname(absolute), { recursive: true });
      await writeFile(absolute, "export default () => null;");
    }
    const plugin = mockupPreviewPlugin();
    const configResolved = plugin.configResolved as (config: ResolvedConfig) => void;
    const buildStart = plugin.buildStart as () => Promise<void>;
    configResolved({ root } as ResolvedConfig);
    await buildStart();
    const source = await readFile(path.join(root, "src/.generated/mockup-components.ts"), "utf8");
    assert.ok(source.includes("./components/mockups/Visible.tsx"));
    assert.ok(source.includes("./components/mockups/nested/Nested.tsx"));
    assert.ok(!source.includes("Private"));
    assert.ok(!source.includes("Hidden"));
    assert.ok(!source.includes("NotTsx"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});