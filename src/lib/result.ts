import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

/**
 * Build a successful tool result containing structured JSON text content.
 */
export function jsonResult(payload: object): CallToolResult {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

/**
 * Build an error tool result. Errors are reported as data (with
 * `isError: true`) so the agent can read them and recover, instead of
 * crashing the server.
 */
export function errorResult(tool: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ ok: false, tool, error: message }, null, 2),
      },
    ],
    isError: true,
  };
}
