// @vitest-environment jsdom
/** @file DesktopCombatRoster.test.tsx — Live group and opponent health presentation. */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DesktopCombatRoster } from './DesktopCombatRoster';
import type { GroupMember } from '../../types';

const { state } = vi.hoisted(() => ({ state: {
    inCombat: false, opponentName: null as string | null, opponentHealthStatus: null as string | null,
    groupMembers: [] as GroupMember[],
    roomNpcs: [] as Array<{ name?: string; short?: string }>,
    roomPlayers: [] as Array<{ name?: string; short?: string }>
} }));
vi.mock('../../stores/useActiveGameState', () => ({
    useActiveCombat: () => state,
    useActiveRoom: () => state,
    useActiveVitals: () => state
}));

// --- Logic Section ---
afterEach(() => {
    cleanup();
    state.inCombat = false;
    state.opponentName = null;
    state.opponentHealthStatus = null;
    state.groupMembers = [];
    state.roomNpcs = [];
    state.roomPlayers = [];
});
it('shows group health outside combat, excludes self and handles unknown health', () => {
    state.groupMembers = [{ id: 1, name: 'Player', hp: '100%' }, { id: 2, name: 'Ally', hp: '55%' }, { id: 3, name: 'Horse', hp: '' }];
    const view = render(<DesktopCombatRoster characterName="Player" />);
    expect(screen.getByText('Ally')).toBeTruthy();
    expect(screen.queryByText('Player')).toBeNull();
    expect(screen.getByLabelText('Ally health: 55%').firstElementChild?.getAttribute('style')).toContain('55%');
    expect(screen.getByLabelText('Horse health: Unknown').getAttribute('data-known')).toBe('false');
    expect(view.container.querySelector('[data-combat-active="true"]')).toBeNull();
});
it('shows mana and move bars alongside health and keeps state/room details', () => {
    state.groupMembers = [{ id: 2, name: 'Ally', hp: '55%', mana: 'Hot', mp: 'Tired', position: 'resting', poison: true, room: 'Bree' }];
    render(<DesktopCombatRoster characterName="Player" />);
    const details = screen.getByLabelText('Ally group details');
    expect(details.textContent).toContain('State: resting, Poisoned');
    expect(details.textContent).toContain('Room: Bree');
    expect(details.textContent).not.toContain('Mana:');
    expect(details.textContent).not.toContain('Moves:');
    expect(screen.getByText('PARTY (1)')).toBeTruthy();
    expect(screen.getByLabelText('Ally health: 55%').firstElementChild?.getAttribute('style')).toContain('55%');
    expect(screen.getByLabelText('Ally mana: Hot').firstElementChild?.getAttribute('style')).toContain('66%');
    expect(screen.getByLabelText('Ally moves: Tired').firstElementChild?.getAttribute('style')).toContain('57%');
    expect(screen.getByLabelText('Opponent and group health').getAttribute('style')).toContain('--groupmate-name-color');
});
it('adds the opponent only while fighting and uses the reported health condition', () => {
    state.inCombat = true; state.opponentName = 'Orc'; state.opponentHealthStatus = 'Wounded';
    const view = render(<DesktopCombatRoster characterName="Player" />);
    expect(screen.getByText('IN COMBAT')).toBeTruthy();
    expect(screen.getByLabelText('Opponent and group health').getAttribute('style')).toContain('--opponent-name-color');
    expect(screen.getByLabelText('Orc health: Wounded')).toBeTruthy();
    expect(view.container.querySelector('[data-combat-active="true"]')).toBeTruthy();
    state.inCombat = false;
    view.rerender(<DesktopCombatRoster characterName="Player" />);
    expect(screen.queryByText('Orc')).toBeNull();
});
it('marks NPC groupmates and NPC opponents with data-npc and sets --npc-name-color', () => {
    state.inCombat = true;
    state.opponentName = 'Morgundul orc-guard';
    state.opponentHealthStatus = 'Wounded';
    state.roomNpcs = [{ name: 'a Morgundul orc-guard' }, { name: 'a pack horse' }];
    state.groupMembers = [{ id: 4, name: 'pack horse', hp: 'healthy', type: 'npc' }];
    render(<DesktopCombatRoster characterName="Player" />);
    const roster = screen.getByLabelText('Opponent and group health');
    expect(roster.getAttribute('style')).toContain('--npc-name-color');
    const npcRows = roster.querySelectorAll('.desktop-combat-roster-row[data-npc="true"]');
    expect(npcRows.length).toBe(2);
});
