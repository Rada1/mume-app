/** @file useTutorialHintCommand.ts — Exposes tutorial actions only in the live player view. */
import { useModeStore } from '../stores/useModeStore';
import { useSessionStore } from '../stores/useSessionStore';
import { useTutorialHintStore } from '../stores/useTutorialHintStore';

// --- Presentation State ---

export function useTutorialHintCommand(): string | null {
    const command = useTutorialHintStore(state => state.command);
    const isLive = useSessionStore(state => state.sessionMode === 'live');
    const isWatchingTarget = useModeStore(state => state.isSpectating && state.activeView === 'target');
    return isLive && !isWatchingTarget ? command : null;
}
