import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isSensitiveFile, truncateDiff } from "./safety.js";

const run = promisify(execFile);

// git is started directly with an argument array, never through a shell:
// nothing inside a file name or a commit message can be interpreted as a command.
async function git(args: string[], cwd: string): Promise<string> {
  const { stdout } = await run("git", args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

export interface StagedDiff {
  diff: string;
  truncated: boolean;
  /** Staged files left out of the diff because they usually hold credentials. */
  excluded: string[];
}

export async function getStagedDiff(cwd = process.cwd()): Promise<StagedDiff> {
  const names = await git(["diff", "--staged", "--name-only", "-z"], cwd);
  const excluded = names.split("\0").filter(Boolean).filter(isSensitiveFile);

  // ":(top)" selects the whole repository from any subfolder; each sensitive file is then
  // removed by its exact path ("literal": no glob characters are interpreted).
  const pathspecs = [":(top)", ...excluded.map((file) => `:(exclude,top,literal)${file}`)];
  const raw = await git(["diff", "--staged", "--", ...pathspecs], cwd);

  return { ...truncateDiff(raw), excluded };
}

export async function commitWithMessage(message: string, cwd = process.cwd()): Promise<void> {
  await git(["commit", "-m", message], cwd);
}
