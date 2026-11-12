import { describe, expect, test } from "vitest";
import { cleanCommitMessage, containsSecrets, isSensitiveFile, stripControlChars, truncateDiff } from "./safety.js";

describe("isSensitiveFile", () => {
  test.each([
    ".env",
    ".env.local",
    ".env.production",
    "apps/api/.env",
    "certs/server.pem",
    "deploy/private.key",
    "keys/release.p12",
    "id_rsa",
    ".ssh/id_ed25519",
    ".npmrc",
    "config/credentials.json",
    "secrets.yml",
  ])("blocks %s", (path) => {
    expect(isSensitiveFile(path)).toBe(true);
  });

  test.each([
    ".env.example",
    ".env.sample",
    "src/env.ts",
    "src/keyboard.ts",
    "docs/secrets.md",
    "README.md",
    "id_rsa.pub",
  ])("allows %s", (path) => {
    expect(isSensitiveFile(path)).toBe(false);
  });

  test("is case-insensitive and handles Windows separators", () => {
    expect(isSensitiveFile("Config\\.ENV")).toBe(true);
  });
});

describe("containsSecrets", () => {
  test("detects well-known key formats", () => {
    expect(containsSecrets("+const k = 'gsk_" + "a".repeat(40) + "'")).toBe(true);
    expect(containsSecrets("+ghp_" + "A1".repeat(18))).toBe(true);
    expect(containsSecrets("+AKIAABCDEFGHIJKLMNOP")).toBe(true);
    expect(containsSecrets("+sk_live_" + "a1".repeat(12))).toBe(true);
    expect(containsSecrets("-----BEGIN RSA PRIVATE KEY-----")).toBe(true);
  });

  test("detects credentials inside a connection string", () => {
    expect(containsSecrets("+DATABASE_URL=postgres://admin:hunter2secret@db.example.com/app")).toBe(true);
  });

  test("detects generic assignments with a plausible value", () => {
    expect(containsSecrets("+API_KEY=abc123def456")).toBe(true);
    expect(containsSecrets('+password: "correct horse"')).toBe(true);
  });

  test("does not flag code that only talks about keys", () => {
    expect(containsSecrets("+function getApiKey(): string | null {")).toBe(false);
    expect(containsSecrets("+// reset the saved token")).toBe(false);
    expect(containsSecrets("+const url = 'https://example.com/docs'")).toBe(false);
  });
});

describe("truncateDiff", () => {
  test("returns short diffs untouched", () => {
    expect(truncateDiff("a\nb\n", 100)).toEqual({ diff: "a\nb\n", truncated: false });
  });

  test("cuts at the last full line within the limit and says so", () => {
    const { diff, truncated } = truncateDiff("line one\nline two\nline three\n", 20);
    expect(truncated).toBe(true);
    expect(diff.startsWith("line one\nline two\n")).toBe(true);
    expect(diff).not.toContain("line three");
    expect(diff).toContain("truncated");
  });

  test("still cuts a single line longer than the limit", () => {
    const { diff, truncated } = truncateDiff("x".repeat(50), 10);
    expect(truncated).toBe(true);
    expect(diff.startsWith("x".repeat(10) + "\n")).toBe(true);
  });
});

describe("stripControlChars", () => {
  test("makes a hostile file name safe to print", () => {
    expect(stripControlChars("\u001b[2J\u001b[31m.env\u0007\u009b0m")).toBe(".env0m");
  });

  test("leaves ordinary and non-ASCII names alone", () => {
    expect(stripControlChars("config/città (1)/.env")).toBe("config/città (1)/.env");
  });
});

describe("cleanCommitMessage", () => {
  test("keeps a normal message as it is", () => {
    expect(cleanCommitMessage("feat(auth): add token rotation")).toBe("feat(auth): add token rotation");
  });

  test("keeps only the first line", () => {
    expect(cleanCommitMessage("fix: handle empty diff\n\nLong body the model added")).toBe("fix: handle empty diff");
  });

  test("removes terminal escape sequences and other control characters", () => {
    expect(cleanCommitMessage("\u001b[31mfix:\u0007 red text\u001b[0m")).toBe("fix: red text");
  });

  test("caps the length", () => {
    expect(cleanCommitMessage("a".repeat(500)).length).toBe(200);
  });

  test("returns an empty string when nothing usable is left", () => {
    expect(cleanCommitMessage(" \n\t ")).toBe("");
  });
});
