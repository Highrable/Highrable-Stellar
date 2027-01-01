import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { formatStaged } from "./format-staged.mjs";

const formatter = fileURLToPath(new URL("../../node_modules/.bin/oxfmt", import.meta.url));

function git(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function withRepo(run) {
  const cwd = mkdtempSync(path.join(os.tmpdir(), "highrable-format-staged-"));
  try {
    git(cwd, "init", "--quiet");
    run(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test("formats and re-stages fully staged files, including names with spaces", () => {
  withRepo((cwd) => {
    writeFileSync(path.join(cwd, "new page.ts"), "export const a = {b:1}");
    git(cwd, "add", "--all");

    formatStaged({ cwd, formatter, log: () => {} });

    assert.equal(git(cwd, "show", ":new page.ts"), "export const a = { b: 1 };\n");
    assert.equal(git(cwd, "diff", "--name-only"), "");
  });
});

test("formats only the staged version of a partially staged file", () => {
  withRepo((cwd) => {
    const file = path.join(cwd, "partial.ts");
    const workingCopy = "export const a = {b:1}\nexport const unfinished = {c:2}";
    writeFileSync(file, "export const a = {b:1}");
    git(cwd, "add", "--all");
    writeFileSync(file, workingCopy);

    formatStaged({ cwd, formatter, log: () => {} });

    assert.equal(git(cwd, "show", ":partial.ts"), "export const a = { b: 1 };\n");
    assert.equal(readFileSync(file, "utf8"), workingCopy);
  });
});

test("leaves unstaged files and paths excluded from CI untouched", () => {
  withRepo((cwd) => {
    const source = "export const a = {b:1}";
    const generated = "packages/backend/convex/_generated/api.ts";
    mkdirSync(path.dirname(path.join(cwd, generated)), { recursive: true });
    writeFileSync(path.join(cwd, generated), source);
    git(cwd, "add", "--all");
    writeFileSync(path.join(cwd, "untracked.ts"), source);

    formatStaged({ cwd, formatter, log: () => {} });

    assert.equal(git(cwd, "show", `:${generated}`), source);
    assert.equal(readFileSync(path.join(cwd, "untracked.ts"), "utf8"), source);
  });
});

test("fails when a staged file cannot be parsed", () => {
  withRepo((cwd) => {
    writeFileSync(path.join(cwd, "broken.ts"), "export const = {");
    git(cwd, "add", "--all");

    assert.throws(() => formatStaged({ cwd, formatter, log: () => {} }));
  });
});
