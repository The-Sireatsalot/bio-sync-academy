import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const mammothDirectory = path.dirname(require.resolve("mammoth/package.json"));

describe("Mammoth with the sprintf-free argparse override", () => {
  it("uses argparse 2 without a sprintf-js dependency", () => {
    const mammothRequire = createRequire(path.join(mammothDirectory, "package.json"));
    const parserPackage = mammothRequire("argparse/package.json");
    expect(parserPackage.version).toBe("2.0.1");
    expect(parserPackage.dependencies?.["sprintf-js"]).toBeUndefined();
  });

  it("preserves the CLI help option", () => {
    const cliPath = path.join(mammothDirectory, "bin/mammoth");
    const help = execFileSync(process.execPath, [cliPath, "--help"], {
      encoding: "utf8",
      timeout: 10_000,
      stdio: ["ignore", "pipe", "pipe"],
    });
    expect(help).toContain("--output-format");
    expect(help).toContain("--output-dir");
  });

  it("passes legacy positional arguments and output options to the converter", () => {
    const cliPath = path.join(mammothDirectory, "bin/mammoth");
    // Isolate argument parsing from DOCX conversion: replace only the CLI's
    // converter entrypoint in a child process, leaving real argparse untouched.
    const script = `
      const cli = process.argv[1];
      const main = require.resolve(${JSON.stringify(path.join(mammothDirectory, "lib/main"))});
      require(main);
      require.cache[main].exports = args => process.stdout.write(JSON.stringify(args));
      process.argv = [process.execPath, cli, ...process.argv.slice(2)];
      require(cli);
    `;
    const runCli = (args: string[]) =>
      JSON.parse(execFileSync(process.execPath, ["-e", script, cliPath, ...args], {
        encoding: "utf8",
        timeout: 10_000,
        stdio: ["ignore", "pipe", "pipe"],
      }));
    expect(runCli(["notes.docx", "output.html"])).toMatchObject({
      "docx-path": "notes.docx",
      "output-path": "output.html",
      output_format: "html",
    });
    expect(runCli(["notes.docx", "--output-dir", "output", "--output-format", "markdown"])).toMatchObject({
      "docx-path": "notes.docx",
      output_dir: "output",
      output_format: "markdown",
    });
  });
});
