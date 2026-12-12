import { describe, expect, it } from '@jest/globals';
import { formatSeasonLabel } from '../seasonUtils';

describe('formatSeasonLabel', () => {
  it('compacts consecutive four-digit season years', () => {
    expect(formatSeasonLabel('2026-2027')).toBe('2026-27');
    expect(formatSeasonLabel('2017-2018')).toBe('2017-18');
  });

  it('handles century boundaries', () => {
    expect(formatSeasonLabel('1999-2000')).toBe('1999-00');
    expect(formatSeasonLabel('2099-2100')).toBe('2099-00');
  });

  it('leaves compact labels unchanged', () => {
    expect(formatSeasonLabel('2025-26')).toBe('2025-26');
  });

  it('leaves nonstandard or nonconsecutive labels unchanged', () => {
    expect(formatSeasonLabel('Fall 2026')).toBe('Fall 2026');
    expect(formatSeasonLabel('2026-2030')).toBe('2026-2030');
  });
});
