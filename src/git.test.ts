import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { commitWithMessage, getStagedDiff } from "./git.js";

// Integration tests against a real, throwaway git repository.
let repo: string;
const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf-8" });
const write = (path: string, content: string) => {
  mkdirSync(join(repo, path, ".."), { recursive: true });
  writeFileSync(join(repo, path), content);
};

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "commit-ai-test-"));
  git("init", "-q");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.com");
  git("config", "commit.gpgsign", "false");
  git("config", "core.autocrlf", "false");
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

test("returns the staged diff", async () => {
  write("src/app.ts", "export const answer = 42;\n");
  git("add", ".");

  const { diff, truncated, excluded } = await getStagedDiff(repo);

  expect(diff).toContain("export const answer = 42;");
  expect(truncated).toBe(false);
  expect(excluded).toEqual([]);
});

test("leaves credential files out of the diff and reports them", async () => {
  write("src/app.ts", "export const answer = 42;\n");
  write(".env", "DATABASE_URL=postgres://admin:hunter2@db/app\n");
  write("certs/server.pem", "PEM-CONTENT-MARKER\n");
  write(".env.example", "DATABASE_URL=\n");
  git("add", ".");

  const { diff, excluded } = await getStagedDiff(repo);

  expect(excluded.sort()).toEqual([".env", "certs/server.pem"]);
  expect(diff).not.toContain("hunter2");
  expect(diff).not.toContain("PEM-CONTENT-MARKER");
  expect(diff).toContain("export const answer = 42;");
  expect(diff).toContain(".env.example");
});

test("works the same from a subfolder of the repository", async () => {
  write("src/app.ts", "export const answer = 42;\n");
  write(".env", "TOKEN=topsecretvalue\n");
  git("add", ".");

  const { diff, excluded } = await getStagedDiff(join(repo, "src"));

  expect(excluded).toEqual([".env"]);
  expect(diff).not.toContain("topsecretvalue");
  expect(diff).toContain("export const answer = 42;");
});

test("a sensitive file whose path contains glob characters is still excluded", async () => {
  write("conf[1]/.env", "TOKEN=topsecretvalue\n");
  write("conf[1]/notes.txt", "hello\n");
  git("add", ".");

  const { diff, excluded } = await getStagedDiff(repo);

  expect(excluded).toEqual(["conf[1]/.env"]);
  expect(diff).not.toContain("topsecretvalue");
  expect(diff).toContain("hello");
});

test("returns an empty diff when only credential files are staged", async () => {
  write(".env", "TOKEN=topsecretvalue\n");
  git("add", ".");

  const { diff, excluded } = await getStagedDiff(repo);

  expect(diff.trim()).toBe("");
  expect(excluded).toEqual([".env"]);
});

test("commits the message literally: shell syntax in it is never executed", async () => {
  write("src/app.ts", "export const answer = 42;\n");
  git("add", ".");
  const message = 'fix: handle "quotes"; $(echo injected) && `echo injected` | cat';

  await commitWithMessage(message, repo);

  expect(git("log", "-1", "--format=%s").trim()).toBe(message);
});

test("rejects outside a git repository", async () => {
  const outside = mkdtempSync(join(tmpdir(), "commit-ai-nogit-"));
  try {
    await expect(getStagedDiff(outside)).rejects.toThrow();
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
});
