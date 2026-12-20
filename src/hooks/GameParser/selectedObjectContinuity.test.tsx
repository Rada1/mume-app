// @vitest-environment jsdom
/** @file selectedObjectContinuity.test.tsx - Verify selection/prediction continuity across follow and drop verbs. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useObjectActionTracker } from './useObjectActionTracker';
import { clearPendingSelectionActions, recordPendingSelectionAction } from './selectedObjectMovement';
import { useUIStore } from '../../stores/useUIStore';
import type { DrawerLine } from '../../types';

// --- Continuity test cases ---
afterEach(() => {
    clearPendingSelectionActions();
    useUIStore.getState().setUI({ selectedObjects: [], selectedObjectIds: new Set(), selectedTarget: null, popoverState: null });
});

it('follows a held knife through remove even when displayName differs, refreshing context in inventory', () => {
    const heldKnife: DrawerLine = {
        id: 'eq-knife-2',
        stableId: 'eq-knife-2',
        text: 'a sharp steel knife',
        html: 'a sharp steel knife',
        isItem: true,
        cmd: 'eqlist',
        context: 'knife',
        prefix: '<wielded>',
    };
    const otherKnife: DrawerLine = {
        id: 'inv-knife-1',
        stableId: 'inv-knife-1',
        text: 'a rusty knife',
        html: 'a rusty knife',
        isItem: true,
        cmd: 'inventorylist',
        context: 'knife',
    };
    let inventory: DrawerLine[] = [otherKnife];
    let equipment: DrawerLine[] = [heldKnife];

    const selected = {
        id: heldKnife.id,
        category: 'cat-worn-object',
        setId: 'cat-worn-object',
        context: 'knife',
        keyword: 'knife',
        displayName: 'steel knife (wielded)',
    };
    useUIStore.getState().setUI({
        selectedObjects: [selected],
        selectedObjectIds: new Set([selected.id]),
        selectedTarget: selected,
        popoverState: { x: 0, y: 0, type: 'menu', entityId: selected.id, ...selected },
    });

    const { result } = renderHook(() => useObjectActionTracker({
        capture: { hasSession: () => false } as never,
        inventoryLines: inventory,
        eqLines: equipment,
        setInventoryLines: update => { inventory = typeof update === 'function' ? update(inventory) : update; },
        setEqLines: update => { equipment = typeof update === 'function' ? update(equipment) : update; },
        extractNoun: () => 'knife',
        ansiConvert: { toHtml: value => value },
    }));

    act(() => {
        recordPendingSelectionAction(selected.id, 'remove', 'knife');
        window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd: 'remove knife' } }));
    });
    act(() => {
        result.current.trackAction('You stop using a sharp steel knife.', 'You stop using a sharp steel knife.');
    });

    const ui = useUIStore.getState();
    expect(ui.selectedTarget).toMatchObject({
        id: heldKnife.id,
        category: 'cat-inventory-object',
        context: '2.knife',
    });
    expect(ui.popoverState).toMatchObject({
        entityId: heldKnife.id,
        category: 'cat-inventory-object',
        context: '2.knife',
    });
});

it('follows an inventory knife to worn when wielded', () => {
    const invKnife: DrawerLine = {
        id: 'inv-knife',
        stableId: 'inv-knife',
        text: 'a sharp steel knife',
        html: 'a sharp steel knife',
        isItem: true,
        cmd: 'inventorylist',
        context: 'knife',
    };
    let inventory: DrawerLine[] = [invKnife];
    let equipment: DrawerLine[] = [];

    const selected = {
        id: invKnife.id,
        category: 'cat-inventory-object',
        setId: 'cat-inventory-object',
        context: 'knife',
        keyword: 'knife',
        displayName: 'a sharp steel knife',
    };
    useUIStore.getState().setUI({
        selectedObjects: [selected],
        selectedObjectIds: new Set([selected.id]),
        selectedTarget: selected,
        popoverState: { x: 0, y: 0, type: 'menu', entityId: selected.id, ...selected },
    });

    const { result } = renderHook(() => useObjectActionTracker({
        capture: { hasSession: () => false } as never,
        inventoryLines: inventory,
        eqLines: equipment,
        setInventoryLines: update => { inventory = typeof update === 'function' ? update(inventory) : update; },
        setEqLines: update => { equipment = typeof update === 'function' ? update(equipment) : update; },
        extractNoun: () => 'knife',
        ansiConvert: { toHtml: value => value },
    }));

    act(() => {
        recordPendingSelectionAction(selected.id, 'wield', 'knife');
        window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd: 'wield knife' } }));
    });
    act(() => {
        result.current.trackAction('You wield a sharp steel knife.', 'You wield a sharp steel knife.');
    });

    const ui = useUIStore.getState();
    expect(ui.selectedTarget?.category).toBe('cat-worn-object');
    expect(ui.popoverState?.category).toBe('cat-worn-object');
});

it('drops continuity on sell, mend, and eat', () => {
    const itemLine: DrawerLine = {
        id: 'inv-item',
        stableId: 'inv-item',
        text: 'a leather jerkin',
        html: 'a leather jerkin',
        isItem: true,
        cmd: 'inventorylist',
        context: 'jerkin',
    };
    let inventory: DrawerLine[] = [itemLine];

    const selectItem = (id: string, displayName: string, context: string) => {
        const selected = {
            id,
            category: 'cat-inventory-object',
            setId: 'cat-inventory-object',
            context,
            keyword: context,
            displayName,
        };
        useUIStore.getState().setUI({
            selectedObjects: [selected],
            selectedObjectIds: new Set([selected.id]),
            selectedTarget: selected,
            popoverState: { x: 0, y: 0, type: 'menu', entityId: selected.id, ...selected },
        });
    };

    const { result } = renderHook(() => useObjectActionTracker({
        capture: { hasSession: () => false } as never,
        inventoryLines: inventory,
        eqLines: [],
        setInventoryLines: update => { inventory = typeof update === 'function' ? update(inventory) : update; },
        setEqLines: vi.fn(),
        extractNoun: () => 'jerkin',
        ansiConvert: { toHtml: value => value },
    }));

    // Sell
    selectItem('inv-item', 'a leather jerkin', 'jerkin');
    act(() => {
        recordPendingSelectionAction('inv-item', 'sell', 'jerkin');
        window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd: 'sell jerkin' } }));
    });
    act(() => {
        result.current.trackAction('You sell a leather jerkin for 5 copper pennies.', 'You sell a leather jerkin for 5 copper pennies.');
    });
    expect(useUIStore.getState().selectedObjects).toEqual([]);
    expect(useUIStore.getState().selectedTarget).toBeNull();

    // Mend
    selectItem('inv-item', 'a leather jerkin', 'jerkin');
    act(() => {
        recordPendingSelectionAction('inv-item', 'mend', 'jerkin');
        window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd: 'mend jerkin' } }));
    });
    act(() => {
        result.current.trackAction('The armorer mends a leather jerkin for 10 copper pennies.', 'The armorer mends a leather jerkin for 10 copper pennies.');
    });
    expect(useUIStore.getState().selectedObjects).toEqual([]);
    expect(useUIStore.getState().selectedTarget).toBeNull();

    // Eat
    selectItem('inv-bread', 'a loaf of waybread', 'waybread');
    act(() => {
        recordPendingSelectionAction('inv-bread', 'eat', 'waybread');
        window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd: 'eat waybread' } }));
    });
    act(() => {
        result.current.trackAction('You eat a loaf of waybread.', 'You eat a loaf of waybread.');
    });
    expect(useUIStore.getState().selectedObjects).toEqual([]);
    expect(useUIStore.getState().selectedTarget).toBeNull();
});
