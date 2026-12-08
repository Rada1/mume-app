// @vitest-environment jsdom
/** @file RecipientSelectPopover.test.tsx - Giving clears the selected object. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { RecipientSelectPopover } from './RecipientSelectPopover';
import { useUIStore } from '../../stores/useUIStore';

it('clears the selection after giving to a recipient', () => {
    const executeCommand = vi.fn();
    const setPopoverState = vi.fn();
    useUIStore.setState({ selectedTarget: { id: 'sword', context: 'sword', category: 'cat-inventory-object' },
        selectedObjectIds: new Set(['sword']), selectedObjects: [{ id: 'sword', context: 'sword', category: 'cat-inventory-object' }] });
    render(<RecipientSelectPopover popoverState={{ x:0, y:0, setId:'give sword' }} roomPlayers={['Bob']} groupMembers={[]}
        executeCommand={executeCommand} setPopoverState={setPopoverState} />);
    fireEvent.click(screen.getByText('Bob'));
    expect(executeCommand).toHaveBeenCalledWith('give sword Bob');
    expect(useUIStore.getState().selectedTarget).toBeNull();
    expect(useUIStore.getState().selectedObjects).toEqual([]);
    expect(setPopoverState).toHaveBeenCalledWith(null);
});
