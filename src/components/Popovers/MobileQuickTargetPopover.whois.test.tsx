/** @file MobileQuickTargetPopover.whois.test.tsx — Selection Whois replies stay in the game log. */
// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { useUIStore } from '../../stores/useUIStore';
import { MobileQuickTargetPopover } from './MobileQuickTargetPopover';

vi.mock('../../context/MapperContext', () => ({ useMapper: () => ({ currentRoomId: '', rooms: {}, preloadedCoordsRef: { current: {} } }) }));

// --- Whois request and response ---
afterEach(() => { cleanup(); document.getElementById('mud-input')?.remove(); useUIStore.getState().setPopoverState(null); });
it('shows the full Consider response in the popover without sending again', () => {
    const entry: CommandActionTargetEntry = {
        id: 'guard', label: 'A gatekeeper', keyword: 'gatekeeper', context: 'gatekeeper',
        category: 'cat-npc', group: 'npcs', scope: 'room',
    };
    useUIStore.getState().setPopoverState({
        x: 0, y: 0, sceneInlineTarget: '#1', entityId: entry.id, setId: entry.category,
    });
    const executeCommand = vi.fn(), close = vi.fn();
    const controller = { game: { inlineCategories: [], roomNum: 1, isSpectateMode: false, executeCommand,
        parser: { setPendingFlags: vi.fn() } }, vitals: { characterInfo: {} },
    } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileQuickTargetPopover entry={entry} controller={controller} close={close} inline />);
    fireEvent.click(screen.getByRole('button', { name: 'Consider' }));
    expect(screen.getByText('Considering…')).toBeTruthy();
    expect(useUIStore.getState().popoverState?.sceneInspectionCommand).toBe('consider gatekeeper');
    act(() => useUIStore.getState().setPopoverState(current => current && ({
        ...current, isCapturingConsider: false, capturedConsiderLines: Array.from({ length: 5 }, (_, index) => `Assessment ${index}`),
    })));
    expect(screen.getByText('Assessment 4')).toBeTruthy();
    expect(executeCommand).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
});
it('sends an ally Whois to the log without opening a response panel', () => {
    const entry = { id:'ally', label:'Elena', keyword:'Elena', context:'Elena', category:'cat-ally', group:'players', scope:'room' } as CommandActionTargetEntry;
    useUIStore.getState().setPopoverState({ x:0, y:0, type:'menu', entityId:'ally', category:'cat-ally', setId:'cat-ally', context:'Elena' });
    const executeCommand = vi.fn(), close = vi.fn();
    const controller = { game: { inlineCategories:[], roomNum:1, isSpectateMode:false, executeCommand,
        initAudio:vi.fn(), isSoundEnabled:false, parser:{ setPendingFlags:vi.fn() } }, vitals:{ characterInfo:{} } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileQuickTargetPopover entry={entry} controller={controller} close={close} />);
    fireEvent.click(screen.getByRole('button', { name:'Whois' }));
    expect(executeCommand).toHaveBeenCalledWith('whois elena', false, false, false, false, { shouldFocus:false, fromUi:true });
    expect(close).not.toHaveBeenCalled();
    expect(useUIStore.getState().popoverState?.isCapturingWhois).toBe(false);
    expect(screen.queryByText(/Looking up player/)).toBeNull();
    act(() => { const current = useUIStore.getState().popoverState!; useUIStore.getState().setPopoverState({ ...current, isCapturingWhois:false, capturedWhoisLines:['Elena is an Elf.'] }); });
    expect(screen.queryByText('Elena is an Elf.')).toBeNull();
    expect(screen.getByRole('button', { name:'Whois' })).toBeTruthy();
});

it('offers only Whois for a remote ally even if the target has room scope', () => {
    const entry = { id:'ally', label:'Elena', keyword:'Elena', context:'Elena', category:'cat-ally-remote', group:'players', scope:'room' } as CommandActionTargetEntry;
    const controller = { game: { inlineCategories:[], roomNum:1, isSpectateMode:false }, vitals:{ characterInfo:{} } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileQuickTargetPopover entry={entry} controller={controller} close={vi.fn()} />);
    expect(screen.getByRole('button', { name:'Whois' })).toBeTruthy();
    expect(screen.queryByRole('button', { name:'Examine' })).toBeNull();
    expect(screen.queryByRole('button', { name:'Follow' })).toBeNull();
    expect(screen.queryByRole('button', { name:'Group' })).toBeNull();
});

it('opens communication choices and prepares a directed message without sending it', () => {
    const entry = { id:'ally', label:'Elena', keyword:'Elena', context:'Elena', category:'cat-ally', group:'players', scope:'room' } as CommandActionTargetEntry;
    const setParley = vi.fn(), executeCommand = vi.fn(), close = vi.fn();
    const controller = { game: { inlineCategories:[], roomNum:1, isSpectateMode:false, viewport:{ isMobile:true }, setParley, executeCommand }, vitals:{ characterInfo:{} } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileQuickTargetPopover entry={entry} controller={controller} close={close} />);
    fireEvent.click(screen.getByRole('button', { name:'Chat' }));
    expect(screen.getByRole('button', { name:'Whisper' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name:'Tell' }));
    const update = setParley.mock.calls[0][0];
    expect(update({ message:'draft' })).toEqual({ active:true, mode:'parley', command:'tell', target:'elena', message:'draft' });
    expect(executeCommand).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
});

it('offers Tell directly for remote allies', () => {
    const entry = { id:'ally', label:'Elena', keyword:'Elena', context:'Elena', category:'cat-ally-remote', group:'players', scope:'remote' } as CommandActionTargetEntry;
    const setParley = vi.fn(), close = vi.fn();
    const controller = { game: { inlineCategories:[], roomNum:1, isSpectateMode:false, viewport:{ isMobile:true }, setParley }, vitals:{ characterInfo:{} } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileQuickTargetPopover entry={entry} controller={controller} close={close} />);
    const input = document.createElement('textarea'); input.id = 'mud-input'; document.body.appendChild(input);
    expect(screen.getByRole('button', { name:'Tell' })).toBeTruthy();
    expect(screen.queryByRole('button', { name:'Chat' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name:'Tell' }));
    const update = setParley.mock.calls[0][0];
    expect(update({ message:'draft' })).toEqual({ active:true, mode:'parley', command:'tell', target:'elena', message:'draft' });
    expect(close).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(input);
});
