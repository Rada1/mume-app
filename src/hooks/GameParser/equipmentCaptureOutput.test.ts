/** @file equipmentCaptureOutput.test.ts - Silent equipment output classification. */
import { expect, it } from 'vitest';
import { isSilentEquipmentCaptureResponseLine } from './equipmentCaptureOutput';

// --- Silent response boundaries ---
it('recognizes equipment headers and colored rows across unrelated live output', () => {
    const progress = { current: { active: false } };
    const check = (text: string, raw = text, silent = true) => isSilentEquipmentCaptureResponseLine(text, raw, silent, progress);
    expect(check('You are using:', '\x1b[1mYou are using:\x1b[0m')).toBe(true);
    expect(check('A friend arrives.')).toBe(false);
    expect(check('a helmet', '\x1b[33m<worn on head>\x1b[0m a helmet')).toBe(true);
    expect(check('a sword', '<wielded> a sword')).toBe(true);
    expect(check('a sword', '<wielded> a sword', false)).toBe(false);
});

it.each(['You are using ...', 'You are equipped with:'])('recognizes the equipment header %s', header => {
    const progress = { current: { active: false } };
    expect(isSilentEquipmentCaptureResponseLine(header, header, true, progress)).toBe(true);
});
