/** @file obsidianStateTone.ts — Highlights for Obsidian state controls. */

// --- Exception-Driven State Tone ---
export type ObsidianStateTone = 'combat' | 'warn' | 'magic' | 'info' | 'alert';

export const getObsidianStateTone = (key: string, value: string | undefined): ObsidianStateTone | null => {
    const v = (value || '').trim().toLowerCase();
    if (!v || v === '—') return null;
    if (key === 'Position') {
        if (v === 'standing') return null;
        if (v === 'fighting' || v === 'incapacitated' || v === 'stunned') return 'combat';
        return 'info';
    }
    if (key === 'Mood') {
        if (v === 'normal') return null;
        if (v === 'berserk' || v === 'aggressive' || v === 'brave') return 'combat';
        return 'warn';
    }
    if (key === 'Cast Speed') return v === 'normal' ? null : 'magic';
    if (key === 'Alertness') return v === 'normal' ? null : 'alert';
    return null;
};
