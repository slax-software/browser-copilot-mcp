# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
