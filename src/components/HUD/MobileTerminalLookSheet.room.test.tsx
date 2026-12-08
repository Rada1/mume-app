// @vitest-environment jsdom
/** @file MobileTerminalLookSheet.room.test.tsx - Room targets in the held View menu. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MobileTerminalLookSheet } from './MobileTerminalLookSheet';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
vi.mock('../../hooks/executeCommandPanelInput', () => ({ executeCommandPanelInput: vi.fn() }));

// --- Room target list ---
afterEach(cleanup);
it('shows room entities and objects with their category colors and no navigation', () => {
    const controller = {
        entries:[
            {id:'npc', label:'a guard', context:'guard', category:'cat-npc', group:'npcs', scope:'room'},
            {id:'object', label:'a sword', context:'sword', category:'cat-room-object', group:'objects', scope:'room'},
            {id:'exit', label:'west', context:'w', category:'cat-exit', group:'objects', scope:'room'},
            {id:'gear', label:'boots', context:'boots', category:'cat-inventory-object', group:'inventory', scope:'self'},
        ],
        game:{triggerHaptic:vi.fn()}, targetSelection:{colorFor:(category:string) => category === 'cat-npc' ? '#ff0000' : '#00ff00'},
    };
    render(<MobileTerminalLookSheet controller={controller as never} activeVerbId="look" onExecuted={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('a guard').style.color).toBe('rgb(255, 0, 0)');
    expect(screen.getByText('a sword').style.color).toBe('rgb(0, 255, 0)');
    expect(screen.queryByText('west')).toBeNull();
    expect(screen.queryByText('boots')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Entities')).toBeNull();
});
it('sends look around when Around is selected', () => {
    const game = { triggerHaptic: vi.fn() };
    const controller = { entries: [], game, targetSelection: { colorFor: () => '' } };
    render(<MobileTerminalLookSheet controller={controller as never} activeVerbId="look" onExecuted={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Around' }));
    expect(executeCommandPanelInput).toHaveBeenCalledWith(game, 'look around');
});
