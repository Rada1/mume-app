// @vitest-environment jsdom
/** @file MobilePeoplePopover.test.tsx - People sections and contextual actions. */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createButton } from '../../utils/buttonFactory';
import { MobilePeoplePopover } from './MobilePeoplePopover';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
vi.mock('../Drawers/LineItem', () => ({ LineItem: ({ line }: { line: { text: string; context?: string } }) =>
    <div>{line.context ? <span className="inline-btn" data-context={line.context}>{line.text}</span> : line.text}</div> }));

// --- Interaction Section ---
afterEach(() => { cleanup(); usePinnedGearReportStore.setState({pending:null, peopleResults:{group:[],online:[],nearby:[]}}); });
it('shows a live group table and actions for group members', () => {
    usePinnedGearReportStore.setState({ peopleResults:{group:[{command:'group Friend remove',lines:['Removed.'],pending:false}],online:[],nearby:[]} });
    const member = { id: 'member', label: 'Friend', context: 'Friend', keyword: 'Friend', category: 'cat-ally', group: 'group', scope: 'room', groupMember:{id:'member', name:'Friend', hp:'healthy', room:'The road'} } as CommandActionTargetEntry;
    const add = createButton({ id: 'add', label: 'Add', command: 'group %n add', setId: 'Group' });
    const remove = createButton({ id: 'remove', label: 'Remove', command: 'group %n remove', setId: 'Group' });
    const action = vi.fn();
    const selectMember = vi.fn();
    render(<MobilePeoplePopover view="group" members={[member]} selfName="Boba" selfRoom={'[32;1mThe road[0m'} selfStats={{hp:132,maxHp:132,mana:134,maxMana:134,move:91,maxMove:91}} found={[]}
        groupCommands={[add, remove]} findCommands={[]} validTargets={button => button === add ? [] : [member]}
        onAction={action} onSelectMember={selectMember} whoLines={[]} />);
    expect(screen.getByRole('table', {name:'Group members'})).toBeTruthy();
    expect(screen.getByText('132/132')).toBeTruthy();
    expect(screen.getByText('healthy')).toBeTruthy();
    expect(screen.getAllByText('The road')).toHaveLength(2);
    expect(screen.queryByText('[32;1mThe road[0m')).toBeNull();
    expect(screen.queryByText('People in the room')).toBeNull();
    expect(screen.queryByLabelText('People action output')).toBeNull();
    expect(screen.queryByRole('tab', {name:'Online'})).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Friend' }));
    expect(selectMember).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Friend' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('group', { name: 'Actions for Friend' }).textContent).not.toContain('Friend');
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('group', { name: 'Actions for Friend' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Friend' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Friend' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(action).toHaveBeenCalledWith(remove, member, expect.anything());
});

it('adds an eligible person from the room without hiding the group table', () => {
    const candidate = { id:'ranger', label:'Ranger', context:'Ranger', keyword:'Ranger', category:'cat-ally', group:'players', scope:'room' } as CommandActionTargetEntry;
    const add = createButton({ id:'mobile-group-add', label:'Add', command:'group %n add', setId:'Group' });
    const onAction = vi.fn();
    render(<MobilePeoplePopover view="group" members={[]} selfName="Boba" selfRoom="Road" selfStats={{hp:0,maxHp:0,mana:0,maxMana:0,move:0,maxMove:0}}
        found={[]} groupCommands={[add]} findCommands={[]} validTargets={() => [candidate]} onAction={onAction} whoLines={[]} />);
    fireEvent.click(screen.getByRole('button', {name:'Add group member'}));
    expect(screen.getByRole('table', {name:'Group members'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name:'Ranger'}));
    expect(onAction).toHaveBeenCalledWith(add, candidate, expect.anything());
    expect(screen.queryByRole('group', {name:'Add group member'})).toBeNull();
});

it('shows every Who line and opens player actions from its name', () => {
    const target = { id:'friend', label:'Friend', context:'Friend', keyword:'Friend', category:'cat-ally-remote', group:'players', scope:'remote' } as CommandActionTargetEntry;
    const whois = createButton({ id:'whois', label:'Whois', command:'whois %n', setId:'information' });
    render(<MobilePeoplePopover view="online" members={[]} selfName="" selfRoom="" selfStats={{hp:0,maxHp:0,mana:0,maxMana:0,move:0,maxMove:0}}
        found={[target]} groupCommands={[]} findCommands={[whois]} validTargets={() => []} onAction={vi.fn()}
        whoLines={[{id:'header',text:'Players in the world:',html:''},{id:'player',text:'Friend the ranger',context:'Friend',html:''},{id:'footer',text:'One player visible.',html:''}]} />);
    expect(screen.getByText('Players in the world:')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText('One player visible.')).toBeTruthy();
    fireEvent.click(screen.getByText('Friend the ranger'));
    expect(screen.getByRole('button', {name:'Whois'})).toBeTruthy();
    act(() => { usePinnedGearReportStore.getState().beginPeopleAction('online', 'whois Friend');
        usePinnedGearReportStore.getState().finishAction('whois Friend', ['Friend is a ranger.']); });
    expect(screen.queryByLabelText('People action output')).toBeNull();
    expect(screen.getByText('Players in the world:')).toBeTruthy();
});
