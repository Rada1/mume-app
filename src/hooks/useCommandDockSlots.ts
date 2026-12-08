/** @file useCommandDockSlots.ts — Keeps command portals attached to the active dock layout. */
import { useLayoutEffect, useState } from 'react';

// --- Command Dock Slots ---

export function useCommandDockSlots(disabled: boolean) {
    const [slots, setSlots] = useState<ReturnType<typeof findSlots>>(null);

    useLayoutEffect(() => {
        const app = document.querySelector<HTMLElement>('.app-container');
        if (disabled || !app) {
            setSlots(null);
            return;
        }

        let current = findSlots(app);
        setSlots(current);
        const observer = new MutationObserver(() => {
            if (current && current.summary.isConnected && current.actions.isConnected
                && current.controls.isConnected && current.menu.isConnected
                && (current.context?.isConnected ?? !app.querySelector('#command-dock-context'))
                && (current.bar?.isConnected ?? !app.querySelector('#command-dock-bar'))
                && (current.retroFooter?.isConnected ?? !app.querySelector('#retro-character-footer'))
                && (current.retroTrigger?.isConnected ?? !app.querySelector('#retro-character-trigger'))) return;
            const next = findSlots(app);
            if (!next && !current) return;
            current = next;
            setSlots(next);
        });
        observer.observe(app, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, [disabled]);

    return slots;
}

function findSlots(app: HTMLElement) {
    const summary = app.querySelector<HTMLElement>('#command-dock-summary');
    const controls = app.querySelector<HTMLElement>('#command-dock-controls');
    const actions = app.querySelector<HTMLElement>('#command-dock-actions');
    const context = app.querySelector<HTMLElement>('#command-dock-context');
    const bar = app.querySelector<HTMLElement>('#command-dock-bar');
    const menu = app.querySelector<HTMLElement>('#command-dock-menu');
    const retroFooter = app.querySelector<HTMLElement>('#retro-character-footer');
    const retroTrigger = app.querySelector<HTMLElement>('#retro-character-trigger');
    return summary && controls && actions && menu ? { summary, controls, actions, context, bar, menu, app, retroFooter, retroTrigger } : null;
}
