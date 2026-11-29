# Contributing

Thanks for your interest. Bug reports and small, focused pull requests are welcome.

## Before you start

For anything larger than a bug fix, open an issue first so we can agree on the approach.

## Setup

```bash
npm install
npm test
npm run typecheck
npm run build
```

## Pull requests

- One change per pull request, with a test that covers it.
- `npm test` and `npm run typecheck` must pass.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`fix: ...`, `feat: ...`).
- Never include real API keys in code, tests or fixtures.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.
