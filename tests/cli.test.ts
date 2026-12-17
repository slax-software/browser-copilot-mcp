import { describe, expect, it } from 'vitest';
import { parseCliArgs } from '../src/cli.js';

describe('parseCliArgs', () => {
  it('defaults to serving', () => {
    expect(parseCliArgs([])).toBe('serve');
  });

  it('recognizes help flags', () => {
    expect(parseCliArgs(['--help'])).toBe('help');
    expect(parseCliArgs(['-h'])).toBe('help');
  });

  it('recognizes version flags', () => {
    expect(parseCliArgs(['--version'])).toBe('version');
    expect(parseCliArgs(['-V'])).toBe('version');
  });

  it('ignores unknown flags', () => {
    expect(parseCliArgs(['--some-client-flag'])).toBe('serve');
  });
});
