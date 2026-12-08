// @vitest-environment jsdom
/** @file MobilePeopleTabs.test.tsx - Switching between Who and Where reports. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MobilePeoplePopover } from './MobilePeoplePopover';
vi.mock('../Drawers/LineItem', () => ({LineItem: ({line}:{line:{text:string}}) => <div>{line.text}</div>}));

// --- Players views ---
afterEach(cleanup);
it('shows and refreshes the selected players report', () => {
    const change = vi.fn();
    render(<MobilePeoplePopover view="online" members={[]} selfName="" selfRoom="" selfStats={{hp:0,maxHp:0,mana:0,maxMana:0,move:0,maxMove:0}}
        found={[]} groupCommands={[]} findCommands={[]} validTargets={() => []} onAction={vi.fn()} onPeopleTab={change}
        whoLines={[{id:'who',text:'Players in the world:',html:''}]} whereLines={[{id:'where',text:'Nearby: Bree',html:''}]} />);
    expect(screen.getByText('Players in the world:')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', {name:'Nearby'}));
    expect(change).toHaveBeenCalledWith('nearby');
    expect(screen.getByText('Nearby: Bree')).toBeTruthy();
    expect(screen.queryByText('Players in the world:')).toBeNull();
});
