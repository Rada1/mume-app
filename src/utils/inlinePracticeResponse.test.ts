/** @file inlinePracticeResponse.test.ts - Inline training keeps feedback and hides the table. */
import { expect, it } from 'vitest';
import { beginInlinePracticeResponse, filterInlinePracticeResponse, isInlinePracticeResponse } from './inlinePracticeResponse';

// --- Response filtering ---
it('keeps training feedback, hides the listing, and stops at the prompt', () => {
 beginInlinePracticeResponse();
 expect(filterInlinePracticeResponse('You took 2 sessions to improve Parry.', false)).toBe(false);
 expect(filterInlinePracticeResponse('You have 7 practice sessions left.', false)).toBe(true);
 expect(filterInlinePracticeResponse('The master can teach you the following:', false)).toBe(true);
 expect(filterInlinePracticeResponse('Skill             Sessions  Knowledge  Difficulty', false)).toBe(true);
 expect(filterInlinePracticeResponse('Parry             2/29      28%        Normal', false)).toBe(true);
 expect(filterInlinePracticeResponse('A wolf arrives from the west.', false)).toBe(false);
 expect(filterInlinePracticeResponse('>', true)).toBe(false);
 expect(isInlinePracticeResponse()).toBe(false);
});
