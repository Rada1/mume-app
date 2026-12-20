// @vitest-environment jsdom
/** @file Verify command subscribers ignore unrelated game updates. */
import React from 'react';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import {
    CommandDispatchContext, GameContext, useCommandDispatch, GroupMembersContext, HeldButtonContext,
    LogActionsContext, LogContext, VitalsContext, useGroupMembers, useHeldButton, useLogActions,
} from './GameContext';

// --- Provider isolation and fallback ---
it('subscribes to the active command provider and refreshes when commands change', () => {
    const observed = vi.fn();
    const Controls = React.memo(function Controls() {
        observed(useCommandDispatch().executeCommand);
        return null;
    });
    const fallback = { executeCommand: vi.fn(), triggerHaptic: vi.fn() };
    const tree = (dispatch?: React.ContextType<typeof CommandDispatchContext>) => (
        <GameContext.Provider value={{ ...fallback } as unknown as React.ContextType<typeof GameContext>}>
            <CommandDispatchContext.Provider value={dispatch}>
                <Controls />
            </CommandDispatchContext.Provider>
        </GameContext.Provider>
    );
    const commands = { executeCommand: vi.fn(), triggerHaptic: vi.fn() };
    const view = render(tree(commands));
    view.rerender(tree(commands));
    expect(observed).toHaveBeenCalledTimes(1);
    expect(observed).toHaveBeenLastCalledWith(commands.executeCommand);
    const next = { ...commands, executeCommand: vi.fn() };
    view.rerender(tree(next));
    expect(observed).toHaveBeenLastCalledWith(next.executeCommand);
    view.rerender(tree());
    expect(observed).toHaveBeenLastCalledWith(fallback.executeCommand);
    view.unmount();
});

// --- Map and button consumers ---
it('skips unrelated log and vitals changes while retaining updates and provider fallbacks', () => {
    const observed = vi.fn();
    const Controls = React.memo(function Controls() {
        observed(useLogActions().addMessage, useHeldButton().heldButton, useGroupMembers());
        return null;
    });
    const actions = { addMessage: vi.fn() } as unknown as React.ContextType<typeof LogActionsContext>;
    const held = { heldButton: null, heldButtonRef: { current: null }, setHeldButton: vi.fn() };
    const group: React.ContextType<typeof GroupMembersContext> = [];
    const fallback = vi.fn();
    const tree = (narrow: boolean, members = group) => (
        <LogContext.Provider value={{ addMessage: fallback } as unknown as React.ContextType<typeof LogContext>}>
            <VitalsContext.Provider value={{ ...held, groupMembers: group } as unknown as React.ContextType<typeof VitalsContext>}>
                <LogActionsContext.Provider value={narrow ? actions : undefined}>
                    <HeldButtonContext.Provider value={narrow ? held : undefined}>
                        <GroupMembersContext.Provider value={narrow ? members : undefined}>
                            <Controls />
                        </GroupMembersContext.Provider>
                    </HeldButtonContext.Provider>
                </LogActionsContext.Provider>
            </VitalsContext.Provider>
        </LogContext.Provider>
    );
    const view = render(tree(true));
    view.rerender(tree(true));
    expect(observed).toHaveBeenCalledTimes(1);
    view.rerender(tree(true, []));
    expect(observed).toHaveBeenCalledTimes(2);
    view.rerender(tree(false));
    expect(observed).toHaveBeenLastCalledWith(fallback, null, group);
    view.unmount();
});
