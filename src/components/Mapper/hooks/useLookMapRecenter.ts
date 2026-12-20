/** @file useLookMapRecenter.ts — Recenter the mapper after a player looks at the room. */
import { useEffect } from 'react';

// --- Logic Section ---
export const isRoomLookCommand = (command: string): boolean => /^(?:l|lo|loo|look)$/i.test(command.trim());

export function useLookMapRecenter(recenter: () => void): void {
    useEffect(() => {
        const onCommand = (event: Event) => {
            const detail = (event as CustomEvent<{ cmd?: string; silent?: boolean; isSystem?: boolean }>).detail;
            if (detail?.cmd && !detail.silent && !detail.isSystem && isRoomLookCommand(detail.cmd)) recenter();
        };
        window.addEventListener('mume-command-sent', onCommand);
        return () => window.removeEventListener('mume-command-sent', onCommand);
    }, [recenter]);
}
