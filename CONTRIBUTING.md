# Contributing to Browser Co-Pilot MCP

Thanks for helping out! This guide covers the dev loop and what a good pull
request looks like.

## Getting started

```sh
git clone https://github.com/slax-software/browser-copilot-mcp.git
cd browser-copilot-mcp
npm install
npx playwright install chromium
```

Node 20+ is required (see `.nvmrc`).

## Development loop

| Command              | What it does                      |
| -------------------- | --------------------------------- |
| `npm run dev`        | Run the server from source (tsx)  |
| `npm test`           | Run the Vitest suite once         |
| `npm run test:watch` | Re-run tests on change            |
| `npm run lint`       | ESLint                            |
| `npm run format`     | Prettier (writes files)           |
| `npm run build`      | Type-check and compile to `dist/` |

Before opening a PR, make sure all four of these pass:

```sh
npm run format:check
npm run lint
npm test
npm run build
```

## Commit style

This repo follows [Conventional Commits](https://www.conventionalcommits.org):

```
feat(tools): add hover tool
fix(browser): relaunch chromium after a crash
docs: clarify HEADLESS configuration
```

Keep commits small and focused – CI runs on every push and PR.

## Pull requests

1. Fork the repo and create a branch: `git checkout -b feat/my-change`.
2. Add tests for behavior changes – the suite mocks Playwright, so no browser
   is needed in CI.
3. Update `README.md` / `CHANGELOG.md` if user-visible behavior changed.
4. Open the PR with a clear description and link any related issue.

## Releases

Maintainers only: pushing a `v*` tag triggers [release.yml](.github/workflows/release.yml),
which publishes to npm via trusted publishing (OIDC – no stored token) and
pushes the Docker image to GHCR. Bump the version in `package.json` and
`src/server.ts` first, and update `CHANGELOG.md`.

## Reporting bugs

Open an issue with your Node version, OS, the client you use, and the exact
tool call + response that went wrong.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
