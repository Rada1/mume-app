/** @file DesktopCommandRightNow.tsx — Contextual "Right Now" action chips directly above the desktop command input. */
import React from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useRoomStore } from '../../stores/useRoomStore';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';

// --- Logic Section ---
interface ContextAction {
    label: string;
    command: string;
    tone?: 'danger' | 'warn' | 'default';
}

const buildContextActions = (
    controller: ReturnType<typeof useCommandTreeController>,
    atShop: boolean,
    roomItems: Record<string, { name?: string; keyword?: string }>,
    roomExits: string[]
): ContextAction[] => {
    const { game, vitals } = controller;
    const target = vitals.target?.trim() || '';
    const actions: ContextAction[] = [];
    const seen = new Set<string>();
    const push = (action: ContextAction) => {
        const key = action.command.toLowerCase();
        if (seen.has(key) || actions.length >= 4) return;
        seen.add(key);
        actions.push(action);
    };

    if (game.inCombat) {
        if (target) {
            push({ label: `Bash ${target}`, command: `bash ${target}`, tone: 'danger' });
            push({ label: `Kick ${target}`, command: `kick ${target}`, tone: 'danger' });
            push({ label: `Consider ${target}`, command: `consider ${target}` });
        }
        push({ label: 'Flee', command: 'flee', tone: 'warn' });
        return actions;
    }

    if (atShop) {
        push({ label: 'List wares', command: 'list' });
        push({ label: 'Value', command: 'value' });
        push({ label: 'Look', command: 'look' });
        return actions;
    }

    const items = Object.values(roomItems);
    const corpse = items.find(item => /corpse/i.test(item.name || item.keyword || ''));
    if (corpse) {
        push({ label: 'Examine corpse', command: 'examine corpse' });
        push({ label: 'Loot corpse', command: 'get all corpse', tone: 'warn' });
    }

    push({ label: 'Look', command: 'look' });

    const firstExit = roomExits[0];
    if (firstExit) {
        push({ label: `Scout ${firstExit}`, command: `scout ${firstExit}` });
    }

    const firstItem = items.find(item => item !== corpse && (item.keyword || item.name));
    if (firstItem) {
        const kw = (firstItem.keyword || firstItem.name || '').trim().split(/\s+/).pop() || '';
        if (kw) push({ label: `Examine ${kw}`, command: `examine ${kw}` });
    }

    if (target) {
        push({ label: `Consider ${target}`, command: `consider ${target}` });
    }

    return actions;
};

const SUGGESTED_STORAGE_KEY = 'mume-desktop-suggested-visible-v1';

// --- Render Section ---
export const DesktopCommandRightNow = ({
    controller,
    atShop,
}: {
    controller: ReturnType<typeof useCommandTreeController>;
    atShop: boolean;
}) => {
    const [showSuggestions, setShowSuggestions] = React.useState(() => {
        try { return localStorage.getItem(SUGGESTED_STORAGE_KEY) !== '0'; } catch { return true; }
    });
    const toggleSuggestions = () => {
        setShowSuggestions(prev => {
            const next = !prev;
            try { localStorage.setItem(SUGGESTED_STORAGE_KEY, next ? '1' : '0'); } catch { /* ignore */ }
            return next;
        });
    };
    const roomItems = useRoomStore(state => state.items);
    const roomExits = useRoomStore(state => state.exits);

    const actions = React.useMemo(
        () => buildContextActions(controller, atShop, roomItems, roomExits),
        [controller, atShop, roomItems, roomExits]
    );

    return (
        <div className="desktop-command-right-now" aria-label="Suggested commands">
            <button
                type="button"
                className={`desktop-command-right-now-label${showSuggestions ? '' : ' is-hidden'}`}
                aria-expanded={showSuggestions}
                title={showSuggestions ? 'Hide suggested commands' : 'Show suggested commands'}
                onClick={toggleSuggestions}
            >
                Suggestions
            </button>
            {showSuggestions && actions.length > 0 && (
                <div className="desktop-command-right-now-chips">
                    {actions.map(action => (
                        <button
                            key={action.command}
                            type="button"
                            className={`desktop-command-right-now-chip${action.tone ? ` is-${action.tone}` : ''}`}
                            title={`Run: ${action.command}`}
                            onPointerEnter={() => controller.game.setCommandPreview?.(action.command)}
                            onPointerLeave={() => controller.game.setCommandPreview?.(null)}
                            onClick={() => executeCommandPanelInput(controller.game, action.command, false, false, false, false, { shouldFocus: false, fromUi: true })}
                        >
                            [{action.label}]
                        </button>
                    ))}
                </div>
            )}
            <div id="desktop-room-actions-slot" className="desktop-room-actions-slot" />
            <div id="desktop-command-views-slot" className="desktop-command-views-slot" />
        </div>
    );
};
