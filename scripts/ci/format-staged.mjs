import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { selectFormatFiles } from "./check-changed-format.mjs";

function run(command, args, { cwd, input } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    const details = result.stderr.trim() || result.stdout.trim();
    throw new Error(details || `${command} ${args[0]} failed.`);
  }
  return result.stdout;
}

function listPaths(args, cwd) {
  return run("git", ["diff", "--no-ext-diff", "--name-only", "-z", ...args], { cwd })
    .split("\0")
    .filter(Boolean);
}

/**
 * Formats the staged version of each file the CI formatting check covers.
 * Files that also have unstaged edits are formatted in the index only, so those
 * edits are never staged or overwritten.
 */
export function formatStaged({ cwd = process.cwd(), formatter = "pnpm", log = console.log } = {}) {
  const files = selectFormatFiles(listPaths(["--cached", "--diff-filter=ACMR"], cwd));
  if (files.length === 0) {
    return;
  }

  const oxfmt = (args, options) =>
    run(formatter, formatter === "pnpm" ? ["exec", "oxfmt", ...args] : args, { cwd, ...options });
  const unstaged = new Set(listPaths([], cwd).map((filePath) => `./${filePath}`));
  const fullyStaged = files.filter((filePath) => !unstaged.has(filePath));
  const partiallyStaged = files.filter((filePath) => unstaged.has(filePath));

  if (fullyStaged.length > 0) {
    oxfmt(["--write", ...fullyStaged]);
    run("git", ["add", "--", ...fullyStaged], { cwd });
  }

  for (const filePath of partiallyStaged) {
    const gitPath = filePath.slice(2);
    const [entry] = run("git", ["ls-files", "--stage", "-z", "--", gitPath], { cwd }).split("\0");
    const [mode, blob] = entry.split(" ");
    const staged = run("git", ["cat-file", "blob", blob], { cwd });
    const formatted = oxfmt([`--stdin-filepath=${gitPath}`], { input: staged });
    if (formatted !== staged) {
      const formattedBlob = run("git", ["hash-object", "-w", "--stdin"], {
        cwd,
        input: formatted,
      }).trim();
      run("git", ["update-index", "--cacheinfo", `${mode},${formattedBlob},${gitPath}`], { cwd });
    }
  }

  log(`Formatted ${files.length} staged file(s).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    formatStaged({ formatter: process.env.OXFMT_BIN || "pnpm" });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
