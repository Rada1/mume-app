/** @file useTutorialHintStore.ts — Tracks the current actionable hint from the live player log. */
import { create } from 'zustand';
import type { Message } from '../types';
import { getGameLogLine, LOG_HINT_HEADER, LOG_HINT_CONTINUATION } from '../utils/logHintLines';
import { getHintDirection, getTutorialHintCommand, matchesTutorialCommand } from '../utils/tutorialHintCommands';

// --- Live Tutorial Hint Tracking ---

interface TutorialHintState {
    command: string | null;
    observe: (messages: readonly Message[]) => void;
    commandSent: (command: string) => void;
    clear: () => void;
}

export const useTutorialHintStore = create<TutorialHintState>((set, get) => {
    let draft: { direction?: string; hasCommand: boolean } | undefined;

    const clear = () => {
        draft = undefined;
        if (get().command !== null) set({ command: null });
    };

    return {
        command: null,
        clear,
        commandSent: sent => {
            if (matchesTutorialCommand(sent, get().command)) clear();
        },
        observe: messages => {
            let command = get().command;
            for (const message of messages) {
                if (message.isSnoop) continue;
                if (message.isRoomArrival && message.isRoomName) command = null;

                const line = getGameLogLine(message);
                const header = line?.match(LOG_HINT_HEADER);
                if (header) draft = { hasCommand: false };
                if (!draft || line === '') continue;

                const text = header?.[1] ?? line?.match(LOG_HINT_CONTINUATION)?.[1];
                if (text === undefined) {
                    draft = undefined;
                    continue;
                }
                if (draft.hasCommand) continue;
                draft.direction ??= getHintDirection(text);
                const action = getTutorialHintCommand(text, draft.direction);
                if (action) {
                    command = action;
                    draft.hasCommand = true;
                }
            }
            if (command !== get().command) set({ command });
        }
    };
});
