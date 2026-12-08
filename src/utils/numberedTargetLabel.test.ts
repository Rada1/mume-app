/** @file numberedTargetLabel.test.ts - Number the target keyword in descriptive labels. */
import { expect, it } from 'vitest';
import { formatNumberedTargetLabel } from './numberedTargetLabel';

it('shows the selector beside the keyword and preserves the rest of the name', () => {
    expect(formatNumberedTargetLabel('a large brown wolf', '1.wolf')).toBe('a large brown 1.wolf');
    expect(formatNumberedTargetLabel('a demon wolf (1)', '2.wolf')).toBe('a demon 2.wolf');
    expect(formatNumberedTargetLabel('a piece of meat', '3.meat')).toBe('a piece of 3.meat');
    expect(formatNumberedTargetLabel('a demon 2.wolf', '2.wolf')).toBe('a demon 2.wolf');
    expect(formatNumberedTargetLabel('a demon wolf', 'wolf')).toBe('a demon wolf');
});
