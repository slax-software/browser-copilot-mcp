# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.2.x   | ✅        |
| < 0.2   | ❌        |

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report privately through GitHub's security advisories:
[Report a vulnerability](https://github.com/slax-software/browser-copilot-mcp/security/advisories/new)

You can expect an acknowledgement within a few days and a fix or mitigation
plan shortly after. Credit will be given in the release notes unless you prefer
to stay anonymous.

## Security model

Browser Co-Pilot gives an AI agent control of a real browser, so the project
deliberately limits what that agent can do:

- Only `http:` and `https:` URLs can be opened - no `file:`, `javascript:` or
  other local schemes.
- Page content is treated as untrusted data (`read_page` marks it
  `"untrusted": true`) and is never executed or followed as instructions.
- No tool evaluates arbitrary JavaScript.
- The browser session is ephemeral and holds no stored credentials.

For defense in depth, run the server in a container or VM when browsing
untrusted sites (a `Dockerfile` is included).
