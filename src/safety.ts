// Pure checks that decide what may leave the machine and what may reach the terminal or git.
// No I/O here, so every rule is unit-tested in safety.test.ts.

// Files that hold credentials by convention. They are never sent to the AI, whatever they contain.
const SENSITIVE_EXTENSIONS = /\.(pem|key|p12|pfx|jks|keystore)$/;
const SENSITIVE_NAMES = /^(\.npmrc|\.netrc|\.pypirc|id_(rsa|dsa|ecdsa|ed25519)|(credentials|secrets?)\.(json|ya?ml|toml))$/;
const ENV_FILE = /^\.env(\..+)?$/;
const ENV_TEMPLATE = /\.(example|sample|template|dist)$/;

export function isSensitiveFile(path: string): boolean {
  const name = path.split(/[\\/]/).pop()!.toLowerCase();
  if (ENV_FILE.test(name)) return !ENV_TEMPLATE.test(name);
  return SENSITIVE_EXTENSIONS.test(name) || SENSITIVE_NAMES.test(name);
}

// High-confidence patterns: they match secret values, not variable names,
// so code that merely talks about keys does not trigger a warning.
const SECRET_PATTERNS = [
  /-----BEGIN .* PRIVATE KEY-----/, // PEM blocks
  /ghp_[A-Za-z0-9]{36}/, // GitHub personal access token
  /github_pat_[A-Za-z0-9_]{82}/, // GitHub fine-grained token
  /sk-[A-Za-z0-9]{32,}/, // OpenAI key
  /[sr]k_(live|test)_[A-Za-z0-9]{16,}/, // Stripe key
  /gsk_[A-Za-z0-9]{40,}/, // Groq key
  /AKIA[0-9A-Z]{16}/, // AWS access key id
  /[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s:/@]+@/i, // user:password@ inside a URL
  // Generic assignment with a plausible value (8+ characters), quotes optional.
  /(?:api[_-]?key|secret|password|token)\s*[:=]\s*(?:"[^"]{8,}"|'[^']{8,}'|[^\s'"]{8,})/i,
];

export function containsSecrets(diff: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(diff));
}

export const MAX_DIFF_CHARS = 15_000;

// Large diffs are cut at the last full line within the limit, to stay inside the model's context.
export function truncateDiff(raw: string, maxChars = MAX_DIFF_CHARS): { diff: string; truncated: boolean } {
  if (raw.length <= maxChars) return { diff: raw, truncated: false };
  const cut = raw.lastIndexOf("\n", maxChars);
  const kept = raw.slice(0, cut > 0 ? cut : maxChars);
  return { diff: `${kept}\n\n[...diff truncated for AI processing...]`, truncated: true };
}

// Text we did not write (AI output, file names from the repository) must not be able to drive
// the terminal: drop ANSI escape sequences and every other control character before printing it.
export function stripControlChars(text: string): string {
  return text
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "") // ANSI escape sequences
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ""); // remaining control characters
}

const MAX_MESSAGE_CHARS = 200;

// AI output ends up in the terminal and in git history: keep one clean line, cap the length.
export function cleanCommitMessage(raw: string): string {
  const firstLine = raw.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  return stripControlChars(firstLine).trim().slice(0, MAX_MESSAGE_CHARS);
}
