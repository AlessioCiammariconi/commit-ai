# commit-ai

AI-powered git commit message generator. Reads your staged diff, generates 3 commit options in [Conventional Commits](https://www.conventionalcommits.org/) format, and lets you pick one.

Powered by [Groq](https://groq.com) (GPT-OSS 120B). Groq has a free tier that needs no credit card; see [Groq's rate limits](https://console.groq.com/docs/rate-limits) for the current quotas.

```
$ commit-ai

○ Reading staged changes...
○ Generating commit messages...

Pick a commit message:
❯ 1. feat(auth): add JWT refresh token rotation
  2. fix(auth): handle expired token edge case
  3. refactor(auth): simplify token validation logic
  e. edit manually
  x. cancel

✔ Committed: feat(auth): add JWT refresh token rotation
```

---

## Install

commit-ai is not on npm yet. Install it from source:

```bash
git clone https://github.com/AlessioCiammariconi/commit-ai.git
cd commit-ai
npm install
npm run build
npm link
```

`npm link` makes the `commit-ai` command available everywhere. Requires Node.js 18+ and git.

---

## Setup

Get a free API key at [console.groq.com](https://console.groq.com) — no credit card needed.

On first run, `commit-ai` will ask for your key and save it to `~/.config/commit-ai/config.json`. You only do this once.

---

## Usage

Stage your changes, then run:

```bash
git add <files>
commit-ai
```

That's it. Pick one of the 3 generated messages, edit manually, or cancel.

### Flags

```bash
commit-ai --reset-key   # remove saved API key and enter a new one
commit-ai --version     # show version
commit-ai --help        # show help
```

### Environment variable

If you prefer not to save the key on disk (e.g. CI/CD), set it via env:

```bash
GROQ_API_KEY=gsk_... commit-ai
```

---

## How it works

1. Runs `git diff --staged` to get your staged changes, leaving out files that usually hold credentials
2. Sends the diff to Groq (GPT-OSS 120B) with a Conventional Commits prompt
3. Parses and sanitizes the 3 returned options
4. You pick one → `git commit -m` executes

The diff is truncated at 15,000 characters before being sent to avoid hitting context limits on large refactors.

---

## Security

- **Your diff is sent to Groq servers.** Do not use commit-ai on proprietary or sensitive codebases without reviewing [Groq's data policy](https://groq.com/privacy-policy/). What Groq does with the request is governed by that policy, not by this tool.
- **Credential files never leave your machine.** Staged files named like `.env`, `.env.*` (except `.env.example` and similar templates), `*.pem`, `*.key`, `*.p12`, `id_rsa`, `.npmrc` or `credentials.json` are removed from the diff before it is sent, and commit-ai tells you which ones it skipped.
- **Secret detection.** If the rest of the diff contains patterns like API keys, passwords, PEM blocks, tokens or `user:password@` URLs, commit-ai warns you and asks for confirmation before sending. Detection is heuristic, not foolproof: prefer `git add <files>` over `git add .`.
- **API key storage.** The key is read from `GROQ_API_KEY` or from `~/.config/commit-ai/config.json`, written with `600` permissions on Unix. On Windows file permissions are not enforced. The key is never printed.
- **No local traces.** commit-ai keeps no log, cache or database of your diffs.
- **No shell.** git is started directly with an argument array, so nothing in a file name or commit message can run as a command.
- **Untrusted model output.** Generated messages are reduced to a single line and stripped of control characters before they reach your terminal or git history.

---

## Development

```bash
npm test          # unit tests + integration tests against a temporary git repository
npm run typecheck
npm run build
```

---

## License

MIT © [Alessio Ciammariconi](https://github.com/AlessioCiammariconi)
