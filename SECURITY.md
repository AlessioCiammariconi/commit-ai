# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems.
Use [private vulnerability reporting](https://github.com/AlessioCiammariconi/commit-ai/security/advisories/new) instead.

Include the commit-ai version, your OS and the steps to reproduce. I will reply as soon as I can; this is a personal project maintained in my spare time.

## Supported versions

Only the latest release on `main` receives fixes.

## Scope

In scope: leaks of credentials or diff content beyond what the README describes, command injection through file names or model output, bypasses of the credential-file filter.

Out of scope: what Groq does with the data it receives (see the Security section of the README), and secrets that the heuristic detector does not recognize, unless the bypass is systematic.
