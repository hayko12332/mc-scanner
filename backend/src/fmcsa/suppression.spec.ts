import { describe, expect, it } from 'vitest';
import { isSuppressed } from './suppression.js';

describe('company opt-out suppression', () => {
  it('hides a company that opted out, by MC or USDOT, in any format', () => {
    expect(isSuppressed(1790556)).toBe(true);
    expect(isSuppressed('MC-1790556')).toBe(true);
    expect(isSuppressed(undefined, 4519648)).toBe(true);
    expect(isSuppressed(undefined, 'USDOT 4519648')).toBe(true);
    expect(isSuppressed('1790556', '4519648')).toBe(true);
  });

  it('leaves every other company visible', () => {
    expect(isSuppressed(1790557)).toBe(false);
    expect(isSuppressed(undefined, 4519649)).toBe(false);
    expect(isSuppressed('', '')).toBe(false);
    expect(isSuppressed(undefined, undefined)).toBe(false);
    expect(isSuppressed(0, 0)).toBe(false);
  });
});
