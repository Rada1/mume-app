/** @file useObsidianCharacterDock.ts — Desktop Obsidian character views and keyboard dismissal. */
import { useCallback, useId, useRef, useState } from 'react';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { ObsidianCharacterView } from '../types';

// --- View and focus ownership ---
export function useObsidianCharacterDock() {
    const [view, select] = useState<ObsidianCharacterView | null>(null);
    const gearSelections = useRef<Record<string, string>>({});
    const panelId = useId();
    const tabs = useRef<HTMLElement>(null);
    const reset = useCallback(() => {
        gearSelections.current = {};
        select(null);
    }, []);
    const focusTab = () => tabs.current?.querySelector<HTMLButtonElement>(`[data-character-view="${view}"]`)?.focus();
    return { view, select, focusTab, tabs, panelId, gearSelections, reset };
}

export function useDesktopObsidianDock(isMobile: boolean) {
    return useSettingsStore(state => !isMobile && state.isObsidianMode && state.theme === 'dark' && !state.isClassicMode);
}
