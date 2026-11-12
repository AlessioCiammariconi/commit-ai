import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from "fs";
import { homedir, platform } from "os";
import { join } from "path";

const CONFIG_DIR = join(homedir(), ".config", "commit-ai");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");

// Single source of truth for the key format, shared with prompt.ts
export const GROQ_KEY_PATTERN = /^gsk_[A-Za-z0-9]{40,}$/;

interface Config {
  groqApiKey: string;
}

export function getApiKey(): string | null {
  // 1. Environment variable: for CI and for anyone who does not want the key on disk
  const envKey = process.env.GROQ_API_KEY;
  if (envKey && GROQ_KEY_PATTERN.test(envKey.trim())) return envKey.trim();

  // 2. Config file
  if (!existsSync(CONFIG_PATH)) return null;
  try {
    const config: Config = JSON.parse(readFileSync(CONFIG_PATH, "utf-8"));
    const key = config.groqApiKey;
    // Validate on read too: a tampered config file must not inject an arbitrary value
    if (!key || typeof key !== "string" || !GROQ_KEY_PATTERN.test(key)) return null;
    return key;
  } catch {
    return null;
  }
}

export function saveApiKey(key: string): void {
  mkdirSync(CONFIG_DIR, { recursive: true });
  // mode is set by writeFileSync itself, so the file never exists with wider permissions
  writeFileSync(CONFIG_PATH, JSON.stringify({ groqApiKey: key }, null, 2), { mode: 0o600 });
  if (platform() === "win32") {
    console.warn(
      "\nWarning: on Windows file permissions are not enforced.\n" +
      "Protect ~/.config/commit-ai/config.json manually if on a shared machine.\n"
    );
  }
}

export function resetApiKey(): void {
  if (existsSync(CONFIG_PATH)) unlinkSync(CONFIG_PATH);
}
