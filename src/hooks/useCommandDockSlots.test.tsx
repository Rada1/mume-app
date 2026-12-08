// @vitest-environment jsdom
/** @file useCommandDockSlots.test.tsx — Verifies that command portals follow a rebuilt dock. */
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useCommandDockSlots } from './useCommandDockSlots';

// --- Replacement Dock Fixture ---

function buildDock() {
    const dock = document.createElement('div');
    for (const name of ['summary', 'controls', 'actions', 'menu']) {
        const slot = document.createElement('div');
        slot.id = `command-dock-${name}`;
        dock.append(slot);
    }
    return dock;
}

it('rebinds to new command slots when the toolbar is remounted', async () => {
    const app = document.createElement('div');
    app.className = 'app-container';
    const first = buildDock();
    app.append(first);
    document.body.append(app);
    const { result, unmount } = renderHook(() => useCommandDockSlots(false));
    try {
        expect(result.current?.actions.parentElement).toBe(first);
        const second = buildDock();
        await act(async () => { first.replaceWith(second); });
        expect(result.current?.actions.parentElement).toBe(second);
    } finally {
        unmount();
        app.remove();
    }
});

it('discovers Retro footer and trigger slots mounted after the command dock', async () => {
    const app = document.createElement('div');
    app.className = 'app-container';
    app.append(buildDock());
    document.body.append(app);
    const { result, unmount } = renderHook(() => useCommandDockSlots(false));
    try {
        const footer = document.createElement('div');
        footer.id = 'retro-character-footer';
        const trigger = document.createElement('div');
        trigger.id = 'retro-character-trigger';
        await act(async () => { app.append(footer, trigger); });
        expect(result.current?.retroFooter).toBe(footer);
        expect(result.current?.retroTrigger).toBe(trigger);
    } finally {
        unmount();
        app.remove();
    }
});
