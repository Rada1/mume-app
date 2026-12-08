// @vitest-environment jsdom
/** @file MobileTerminalDirectionSheet.test.tsx - Held direction command grid. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MobileTerminalDirectionSheet } from './MobileTerminalDirectionSheet';

vi.mock('../../hooks/executeCommandPanelInput', () => ({ executeCommandPanelInput: vi.fn() }));
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';

// --- Direction grid ---
afterEach(cleanup);
it('shows door and observation commands together without headers or filters', () => {
    const controller = { game: { gameState:'playing', isSpectateMode:false, triggerHaptic:vi.fn() },
        entries:[{ category:'cat-exit', keyword:'w', context:'west', hasDoor:true }] };
    const tree = { grouped:[{}, { buttons:['open','close','unlock','lock','pick','knock'].map(verb => ({id:verb, label:verb[0].toUpperCase() + verb.slice(1), command:`${verb} %n`})) }], sectionFor:() => 'Doors' };
    render(<MobileTerminalDirectionSheet controller={controller as never} tree={tree as never} direction="w" onExecuted={vi.fn()} />);
    expect(screen.getByRole('button', {name:'Open'})).toBeTruthy();
    expect(screen.getByRole('button', {name:'Scout'})).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('West')).toBeNull();
    expect(Array.from(screen.getByLabelText('West actions').querySelectorAll('.mobile-terminal-direction-grid > *')).map(element => element.textContent))
        .toEqual(['Open','Look','Unlock','Knock','Scout','Pick','Close','Watch','Lock','Search']);
    fireEvent.click(screen.getByRole('button', {name:'Open'}));
    expect(executeCommandPanelInput).toHaveBeenCalledWith(controller.game, 'open exit w');
    fireEvent.click(screen.getByRole('button', {name:'Search'}));
    expect(executeCommandPanelInput).toHaveBeenCalledWith(controller.game, 'search w');
});
