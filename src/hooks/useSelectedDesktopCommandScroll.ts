/** @file useSelectedDesktopCommandScroll.ts - Keep selected desktop actions visible without scrolling other panels. */
import { useLayoutEffect, useRef } from 'react';

// --- Local action-list scroll ---
export const revealSelectedCommand = (list: HTMLElement, command: string): void => {
    const row = Array.from(list.querySelectorAll<HTMLElement>('[data-terminal-verb]'))
        .find(element => element.dataset.terminalVerb === command);
    if (!row) return;
    const bounds = list.getBoundingClientRect();
    const selectedBounds = row.getBoundingClientRect();
    if (selectedBounds.top < bounds.top || selectedBounds.bottom > bounds.bottom) {
        list.scrollTop += selectedBounds.top - bounds.top - (list.clientHeight - selectedBounds.height) / 2;
    }
};

export const useSelectedDesktopCommandScroll = (enabled: boolean, tileId: string,
    command: string | undefined, groupId: string, classTag: string) => {
    const listRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (enabled && listRef.current && command) revealSelectedCommand(listRef.current, command);
    }, [enabled, tileId, command, groupId, classTag]);
    return listRef;
};
