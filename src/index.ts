import * as p from "@clack/prompts";
import Groq from "groq-sdk";
import { getApiKey, saveApiKey, resetApiKey } from "./config.js";
import { getStagedDiff, commitWithMessage, type StagedDiff } from "./git.js";
import { containsSecrets, stripControlChars } from "./safety.js";
import { generateCommitMessages } from "./ai.js";
import { askForApiKey, selectCommitMessage } from "./prompt.js";

declare const __VERSION__: string;

function showHelp() {
  console.log(`
commit-ai — AI-powered git commit message generator

Usage:
  commit-ai             Generate commit messages for staged changes
  commit-ai --reset-key Reset saved API key
  commit-ai --version   Show version
  commit-ai --help      Show this help

Requirements:
  - Run inside a git repository
  - Stage changes with git add before running
  - Free Groq API key from https://console.groq.com

Environment:
  GROQ_API_KEY          API key via env var (overrides saved config)
`);
}

async function main() {
  const arg = process.argv[2];

  if (arg === "--help" || arg === "-h") { showHelp(); process.exit(0); }
  if (arg === "--version" || arg === "-v") { console.log(__VERSION__); process.exit(0); }
  if (arg === "--reset-key") {
    resetApiKey();
    console.log("API key removed. Run commit-ai to set a new one.");
    process.exit(0);
  }

  p.intro("commit-ai");

  // 1. Get the API key, or ask for it on first run
  let apiKey = getApiKey();
  if (!apiKey) {
    apiKey = await askForApiKey();
    saveApiKey(apiKey);
    p.log.success("API key saved to ~/.config/commit-ai/config.json");
  }

  // 2. Read the staged diff
  const spinner = p.spinner();
  spinner.start("Reading staged changes...");

  let staged: StagedDiff;
  try {
    staged = await getStagedDiff();
  } catch {
    spinner.stop("Failed to read git diff.");
    p.cancel("Make sure git is installed and you are inside a git repository.");
    process.exit(1);
  }
  const { diff, truncated, excluded } = staged;
  spinner.stop("Staged changes read.");

  // 3. Files that usually hold credentials never leave the machine
  if (excluded.length > 0) {
    p.log.warn(
      "These staged files look like they hold credentials and will NOT be sent to Groq:\n" +
      // file names come from the repository: never print them raw
      excluded.map((file) => `  ${stripControlChars(file)}`).join("\n") +
      "\nThey are still staged: unstage them with `git restore --staged <file>` if that was a mistake."
    );
  }

  if (!diff.trim()) {
    p.cancel(
      excluded.length > 0
        ? "Nothing else is staged, so there is no diff to describe."
        : "No staged changes found. Run `git add` first."
    );
    process.exit(1);
  }

  // 4. Warn when the diff was truncated
  if (truncated) {
    p.log.warn(
      "Large diff — truncated to 15,000 characters before sending to AI.\n" +
      "Some changes may not be reflected in the generated messages."
    );
  }

  // 5. Ask before sending a diff that looks like it contains secrets
  if (containsSecrets(diff)) {
    p.log.warn(
      "Potential secrets detected in your diff.\n" +
      "This diff will be sent to Groq servers. Proceed with caution."
    );
    const confirmed = await p.confirm({
      message: "Send diff to Groq anyway?",
      initialValue: false,
    });
    if (p.isCancel(confirmed) || !confirmed) {
      p.cancel("Aborted. Check your staged files.");
      process.exit(0);
    }
  }

  // 6. Generate the messages
  spinner.start("Generating commit messages...");

  let messages: string[];
  try {
    messages = await generateCommitMessages(apiKey, diff);
  } catch (err) {
    spinner.stop("Failed to generate messages.");
    // 401 means the key was revoked or is wrong: offer to reset it
    if (err instanceof Groq.APIError && err.status === 401) {
      p.log.error("Groq API key is invalid or revoked.");
      const reset = await p.confirm({ message: "Reset saved key and enter a new one?" });
      if (!p.isCancel(reset) && reset) {
        resetApiKey();
        p.log.info("Key removed. Run commit-ai again to set a new one.");
      }
    } else {
      p.cancel(`Groq API error: ${err instanceof Error ? err.message : String(err)}`);
    }
    process.exit(1);
  }

  spinner.stop("Done.");

  // 7. Let the user pick, edit or cancel
  const selected = await selectCommitMessage(messages);
  if (!selected) {
    p.cancel("Commit cancelled.");
    process.exit(0);
  }

  // 8. Commit
  try {
    await commitWithMessage(selected);
    p.outro(`Committed: ${selected}`);
  } catch (err) {
    p.cancel(`Git commit failed: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`commit-ai failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
