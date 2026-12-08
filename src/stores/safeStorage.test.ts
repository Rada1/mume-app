// @vitest-environment jsdom
/**
 * @file safeStorage.test.ts
 * @description Persisted stores must survive localStorage quota errors.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeStateStorage } from './safeStorage';
import { useEffectTimerStore } from './useEffectTimerStore';

describe('safeStorage', () => {
    afterEach(() => vi.restoreAllMocks());

    it('swallows QuotaExceededError and keeps in-memory state updating', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        });
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(() => safeStateStorage.setItem('mume-effect-timers', '{}')).not.toThrow();
        expect(() => useEffectTimerStore.getState().setCurrentCharacter('Ellessar')).not.toThrow();
        expect(useEffectTimerStore.getState().currentCharacter).toBe('Ellessar');
    });
});
