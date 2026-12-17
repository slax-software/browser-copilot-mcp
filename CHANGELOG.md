# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0] - 2026-12-17

### Added

- Landing website in `website/`, deployed to GitHub Pages: aurora background,
  animated hero demo, interactive tools explorer, comparison table, share
  section and a 404 page.
- Numbered guides in `docs/`: install, tools reference, clients and architecture.
- Hero banner and logo in `repo-assets/`.
- More README graphics: tools grid, how-it-works diagram, animated demo and an
  ad banner (`repo-assets/`).
- `examples/agent-demo.mjs`: a runnable end-to-end demo that drives the built
  server through the MCP SDK against a real browser.

### Fixed

- The controller now recovers when Chromium crashes or disconnects instead of
  staying in a broken state.

### Changed

- README restructured after popular open-source project layouts: hero image,
  badge row, table of contents, comparison table, FAQ, limitations and
  disclaimer sections.

## [0.2.0] - 2026-12-17

### Added

- `read_page` now also returns the page links (`{ text, href }`, capped at 100)
  so agents can navigate without guessing selectors.
- `screenshot` accepts `fullPage` to capture the entire scrollable page.
- JS dialogs (`alert`/`confirm`/`prompt`) are auto-dismissed so actions never hang.
- CLI flags: `--help`/`-h` and `--version`/`-V`.
- Dockerfile and `.dockerignore` for containerized use.
- `AGENTS.md` for AI coding agents, `SECURITY.md`, GitHub issue templates,
  a pull request template and Dependabot configuration.
- `examples/agent-setup-prompt.md`: a copy-paste prompt that lets an agent
  install and connect the server by itself.

### Changed

- README redesigned with a logo, badges, table of contents, Docker and
  architecture sections.

## [0.1.0] - 2026-12-17

### Added

- MCP server over stdio with seven browser tools: `open`, `read_page`,
  `screenshot`, `click`, `type`, `press` and `close`.
- Playwright-driven Chromium with lazy launch, session reuse and graceful
  shutdown on `SIGINT`/`SIGTERM`.
- URL policy that only allows `http:` and `https:` navigation.
- Untrusted page content handling: `read_page` output is flagged and annotated
  so agents never treat page text as instructions.
- Structured JSON tool results and error results (`isError: true`) instead of
  server crashes.
- `HEADLESS=false` to watch the browser run, and `BROWSER_TIMEOUT_MS` to tune
  action timeouts.
- Vitest test suite with a mocked Playwright layer and an in-memory MCP
  client/server round trip.
- ESLint + Prettier configuration and a GitHub Actions CI workflow running
  format check, lint, tests and build on Node 20 and 22.
