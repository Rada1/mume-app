// @vitest-environment jsdom
/** @file DesktopCommandDrawer.test.tsx — Direct command clicks keep category navigation open. */
import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DesktopCommandDrawer } from './DesktopCommandDrawer';
import { runOrPrefillDesktopCommand } from './DesktopCommandBar';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';

vi.mock('./DesktopCommandBar', () => ({ runOrPrefillDesktopCommand: vi.fn() }));
vi.mock('../../hooks/useLeftCommandPanelPosition', () => ({ useLeftCommandPanelPosition: () => ({ left: 0, top: 0 }) }));
vi.mock('../../utils/desktopCommandGroups', async importOriginal => ({
    ...await importOriginal<typeof import('../../utils/desktopCommandGroups')>(),
    getDesktopCommandGroupSubgroups: () => [{ id: 'info', label: 'Info', commands: [
        { id: 'look', label: 'Look', command: 'look', setId: 'info' },
        { id: 'score', label: 'Score', command: 'score', setId: 'info' },
    ] }]
}));

it('sends multiple direct commands without dismissing the panel', () => {
    const onClose = vi.fn();
    const controller = { game: { characterName: 'Test' } } as unknown as ReturnType<typeof useCommandTreeController>;
    const tree = { grouped: [] } as unknown as ReturnType<typeof useCommandTree>;
    const view = render(<DesktopCommandDrawer groupId="info" controller={controller} tree={tree} atShop={false} onClose={onClose}/>);
    try {
        fireEvent.click(screen.getByRole('button', { name: /^Look/i }));
        fireEvent.click(screen.getByRole('button', { name: /^Score/i }));
        expect(runOrPrefillDesktopCommand).toHaveBeenCalledTimes(2);
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Close commands' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
        view.unmount();
    }
});
