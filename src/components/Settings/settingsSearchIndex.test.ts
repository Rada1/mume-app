/**
 * @file settingsSearchIndex.test.ts
 * @description Unit tests for Settings search matching and tab/section routing.
 */

import { describe, expect, it } from 'vitest';
import { searchSettings } from './settingsSearchIndex';

// --- Tests ---

describe('settingsSearchIndex', () => {
    it('returns empty array for blank query', () => {
        expect(searchSettings('   ')).toEqual([]);
    });

    it('finds settings across tabs and returns section routing metadata', () => {
        const embers = searchSettings('ember count');
        expect(embers.length).toBeGreaterThan(0);
        expect(embers[0].tab).toBe('appearance');
        expect(embers[0].sectionId).toBe('immersion-fine-tuning');

        const traits = searchSettings('inline traits');
        expect(traits.length).toBeGreaterThan(0);
        expect(traits[0].tab).toBe('controls');
        expect(traits[0].controlsSubTab).toBe('traits');

        const autoSave = searchSettings('auto-save');
        expect(autoSave.length).toBeGreaterThan(0);
        expect(autoSave[0].tab).toBe('replays');
    });

    it('requires all search terms to match', () => {
        expect(searchSettings('embers websocket')).toEqual([]);
    });
});
