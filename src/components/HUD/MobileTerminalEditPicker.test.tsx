// @vitest-environment jsdom
/** @file MobileTerminalEditPicker.test.tsx - Editing selects filters and assigns individual commands. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createButton } from '../../utils/buttonFactory';
import { MOBILE_TERMINAL_TILES } from '../../utils/mobileTerminalDeck';
import type { SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import { MobileTerminalEditPicker } from './MobileTerminalEditPicker';

// --- Editor interactions ---
it('assigns a chosen command to the selected swipe slot', () => {
    const nod = createButton({ id: 'eat', label: 'Eat', command: 'eat %n', setId: 'items' });
    const drink = createButton({ id: 'drink', label: 'Drink', command: 'drink %n', setId: 'items' });
    const tile: SuggestedTerminalTile = { ...MOBILE_TERMINAL_TILES.find(item => item.id === 'food')!, commands: [nod, drink],
        button: { ...nod, swipeCommands: { up: drink.command } }, suggestedKey: 'fixed-food', suggestedLabel: 'Food', suggestedAccent: '', suggestedCommand: nod };
    const assign = vi.fn();
    render(<MobileTerminalEditPicker tile={tile} onAssign={assign} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit left/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Drink' }));
    expect(assign).toHaveBeenCalledWith('left', drink);
    expect(screen.getByRole('button', { name: /Edit center/ })).toBeTruthy();
});
