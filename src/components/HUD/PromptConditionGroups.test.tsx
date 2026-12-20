/** @file PromptConditionGroups.test.tsx — Affect rotation and live priority. */
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { PromptConditionGroups } from './PromptConditionGroups';

// --- Active character fixture ---
const vitals = { position: 'standing', characterInfo: { name: 'Test', affectedBy: [] as string[] },
    gmcpAffects: [] as string[], conditions: {} as Record<string, boolean> };
const timers: { name: string; catalogId: string; target: string; expiresAt: number; kind: string }[] = [];
vi.mock('../../stores/useActiveGameState', () => ({ useActiveVitals: () => vitals }));
vi.mock('../../hooks/useActiveEffectTimers', () => ({ useActiveEffectTimers: () => timers }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

// --- Live updates ---
it('filters waiting and duplicates, cycles, prioritizes new needs and pins poison', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    const node = document.createElement('div');
    const root = createRoot(node);
    const update = (...names: string[]) => act(() => {
        vitals.gmcpAffects = names;
        root.render(<PromptConditionGroups />);
    });
    try {
        update('waiting');
        expect(node.textContent).toBe('');
        timers.push({ name: 'shield', catalogId: 'shield', target: 'self', expiresAt: Date.now() + 60000, kind: 'spell' });
        update('bless', 'Bless', 'shield');
        expect(node.textContent).toBe('shield~1m+1');
        act(() => vi.advanceTimersByTime(5000));
        expect(node.textContent).toBe('bless+1');
        update('shield', 'bless', 'hungry');
        expect(node.textContent).toBe('hungry+2');
        update('shield', 'poison', 'hungry');
        act(() => vi.advanceTimersByTime(18000));
        expect(node.textContent).toBe('poison+2');
        expect(document.querySelectorAll('.affect-list li')).toHaveLength(3);
        timers.length = 0;
        update('riding');
        expect(node.textContent).toBe('riding');
        update();
        expect(node.textContent).toBe('');
        vitals.conditions = { hungry: true, thirsty: true, waiting: true };
        vitals.characterInfo.affectedBy = ['armour', 'Bless', 'bless'];
        const spell = { name: 'shield', catalogId: 'shield', target: 'Test', expiresAt: Date.now() + 15000, kind: 'spell' };
        timers.push(spell, { ...spell, name: 'blind', target: 'Other' }, { ...spell, name: 'delay', kind: 'cooldown' });
        update('thirsty');
        expect(node.textContent).toBe('hungry+4');
        expect([...document.querySelectorAll('.affect-list li')].map(li => li.textContent?.trim()))
            .toEqual(['hungry', 'thirsty', 'shield ~1m', 'armour', 'Bless']);
        act(() => vi.advanceTimersByTime(6000));
        expect(node.textContent).toBe('thirsty+4');
        act(() => vi.advanceTimersByTime(6000));
        expect(node.textContent).toBe('shield~1m+4');
        act(() => vi.advanceTimersByTime(3000));
        expect(document.querySelector('.affect-list')?.textContent).not.toContain('shield');
        vitals.conditions.hungry = false;
        update('thirsty');
        expect(document.querySelector('.affect-list')?.textContent).not.toContain('hungry');
    } finally { act(() => root.unmount()); }
});
