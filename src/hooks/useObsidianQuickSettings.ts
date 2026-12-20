/** @file useObsidianQuickSettings.ts — Click and keyboard handling for anchored Obsidian settings. */
import { useCallback, useEffect, useId, useRef } from 'react';
import { useQuickStateMenuPosition } from './useQuickStateMenuPosition';

// --- Terminal posture shortcut ---
export function terminalPostureCommand(stance?: string) {
    switch (stance?.trim().toLowerCase()) {
        case 'standing': return 'rest';
        case 'sleeping': return 'wake';
        default: return 'stand';
    }
}

// --- Setting disclosure ---
export function useObsidianQuickSettings(active: string | null, setActive: (label: string | null) => void, mobileLandscape = false) {
    const menuId = useId();
    const focusOnOpen = useRef(true);
    const placement = useQuickStateMenuPosition(active, !mobileLandscape);
    const { anchorRef, menuRef } = placement;
    const focusMenu = useCallback(() => {
        const menu = menuRef.current;
        (menu?.querySelector<HTMLElement>('button[aria-pressed="true"]') ?? menu?.querySelector('button') ?? menu)?.focus();
    }, [menuRef]);
    const close = useCallback((returnFocus = false) => {
        if (returnFocus) anchorRef.current?.focus();
        setActive(null);
    }, [anchorRef, setActive]);
    useEffect(() => {
        if (!active) return;
        const outside = (event: PointerEvent) => {
            if (event.target instanceof Element && event.target.closest('.retro-tui-popover, .obsidian-quick-setting-menu, [data-quick-state-sheet="true"]')) return;
            if (event.target instanceof Node && !anchorRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) close();
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [active, anchorRef, menuRef, close]);
    useEffect(() => {
        if (!active || !focusOnOpen.current) return;
        focusMenu();
    }, [active, focusMenu]);
    const open = (label: string, button: HTMLElement, focus = true) => {
        anchorRef.current = button;
        focusOnOpen.current = focus;
        if (focus && active === label) focusMenu();
        setActive(label);
    };
    return { ...placement, menuId, close, open };
}
