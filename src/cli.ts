export type CliAction = 'help' | 'version' | 'serve';

export const USAGE = `Browser Co-Pilot MCP - give AI agents control of a real browser

Usage:
  browser-copilot-mcp [options]

Options:
  -h, --help     Show this help text
  -V, --version  Print the version

Environment:
  HEADLESS            "false" to show the browser window (default: headless)
  BROWSER_TIMEOUT_MS  Action timeout in milliseconds (default: 15000)
`;

/**
 * Parse process arguments into a single action. Anything unknown is ignored
 * so MCP clients can pass their own flags without breaking the server.
 */
export function parseCliArgs(argv: readonly string[]): CliAction {
  if (argv.includes('--help') || argv.includes('-h')) {
    return 'help';
  }
  if (argv.includes('--version') || argv.includes('-V')) {
    return 'version';
  }
  return 'serve';
}
