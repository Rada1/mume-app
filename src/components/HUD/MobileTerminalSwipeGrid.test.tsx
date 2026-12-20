// @vitest-environment jsdom
/** @file MobileTerminalSwipeGrid.test.tsx - Verifies position and execution of saved swipe commands. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createButton } from '../../utils/buttonFactory';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { MobileTerminalSwipeGrid } from './MobileTerminalSwipeGrid';

// --- Swipe Positions ---
it('places the center and directional assignments in their matching cells', () => {
    const nod = createButton({ id: 'nod', label: 'Nod', command: 'nod', setId: 'social' });
    const wave = createButton({ id: 'wave', label: 'Wave', command: 'wave', setId: 'social' });
    const tile = { id: 'chat', button: nod, commands: [nod, wave] } as MobileTerminalTile;
    const select = vi.fn();
    render(<MobileTerminalSwipeGrid tile={tile} getSwipeCommand={(_, direction) => direction === 'ne' ? wave : null}
        selectedCommand={null} onSelect={select} isDisabled={() => false} />);
    const cells = screen.getByRole('group', { name: 'Swipe direction commands' }).children;
    expect(cells[2].getAttribute('aria-label')).toBe('ne: Wave');
    expect(cells[4].getAttribute('aria-label')).toBe('center: Nod');
    expect(cells[4].textContent).toBe('Nod');
    expect(cells[2].textContent).toBe('↗Wave');
    fireEvent.click(cells[2]);
    expect(select).toHaveBeenCalledWith(wave, expect.anything());
});
