// @vitest-environment jsdom
/** @file MobileTerminalDeck.test.tsx — Target preview text color matches the inline log button color. */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { CustomButton } from '../../types';
import { createButton } from '../../utils/buttonFactory';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import { useUIStore } from '../../stores/useUIStore';
import { MobileTerminalDeckGrid, MobileTerminalPredictionRow } from './MobileTerminalDeck';

vi.mock('../../context/GameContext', () => ({
    useCommandDispatch: () => ({ executeCommand: vi.fn() }),
}));

// --- Logic Section ---
const makeCmd = (id: string, command: string, label: string): CustomButton => ({
    ...createButton({ id, label, command, setId: 'inline-cat-npc' }),
    display: 'inline',
});

const orcTarget: CommandActionTargetEntry = {
    id: 'roomchars:1',
    label: 'lithe orc',
    keyword: 'orc',
    context: 'orc',
    category: 'cat-npc-enemy',
    group: 'npcs',
    scope: 'room',
};

describe('MobileTerminalDeck target preview colors', () => {
    afterEach(() => {
        cleanup();
        useUIStore.setState({ selectedTarget: null, popoverState: null });
    });

    it('colors the selected target token in mobile deck tiles and predictions', () => {
        useUIStore.setState({
            selectedTarget: {
                id: 'roomchars:1',
                displayName: 'lithe orc',
                keyword: 'orc',
                context: 'orc',
                category: 'cat-npc-enemy',
                setId: 'inline-cat-npc',
                accentColor: 'rgb(255, 85, 85)',
            },
        });
        const attackCmd = makeCmd('c1', 'kill %n', 'Kill');
        const suggestedTile: SuggestedTerminalTile = {
            id: 'skills',
            suggestedKey: 'sug-attack',
            suggestedLabel: 'Attack',
            suggestedAccent: '#ef4444',
            suggestedCommand: attackCmd,
            suggestedTarget: orcTarget,
            label: 'Skills',
            itemsHeader: 'Skills',
            groups: [],
            preferred: 'kill',
            accent: '#ef4444',
            button: attackCmd,
            commands: [attackCmd],
        };
        const noopHandlers = () => ({ onPointerDown: () => {} });

        const grid = render(
            <MobileTerminalDeckGrid
                tiles={[suggestedTile]}
                deckMode="suggested"
                groupCount={0}
                pressingTileId={null}
                activeSwipe={null}
                getSwipeCommand={() => null}
                getFoodQuickTarget={() => undefined}
                getValidTargetsForCommand={() => [orcTarget]}
                handlers={noopHandlers}
            />
        );
        const gridTarget = grid.container.querySelector<HTMLElement>('.mobile-terminal-preview-target');
        expect(gridTarget?.textContent).toBe('orc');
        expect(gridTarget?.style.color).toBe('rgb(255, 85, 85)');

        const row = render(
            <MobileTerminalPredictionRow
                suggestions={[suggestedTile]}
                activeSwipe={null}
                handlers={noopHandlers}
                getFoodQuickTarget={() => undefined}
            />
        );
        const rowTarget = row.container.querySelector<HTMLElement>('.mobile-terminal-preview-target');
        expect(rowTarget?.textContent).toBe('orc');
        expect(rowTarget?.style.color).toBe('rgb(255, 85, 85)');
    });
});
