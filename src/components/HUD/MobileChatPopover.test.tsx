// @vitest-environment jsdom
/** @file MobileChatPopover.test.tsx - Chat history stays visible while choosing a recipient. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { createButton } from '../../utils/buttonFactory';
import { MobileChatPopover } from './MobileChatPopover';
import { MobileUtilityPopover } from './MobileUtilityPopover';
import { useInputStore } from '../../stores/useInputStore';

vi.mock('../Messages/ChatTranscriptContent', () => ({ ChatTranscriptContent: () => <div>Chat history</div> }));
vi.mock('../../hooks/useWhoListRefresh', () => ({ useWhoListRefresh: () => vi.fn() }));

// --- Recipient selection ---
afterEach(cleanup);
it('restores the last directed channel and recipient when reopened', () => {
    const tell = createButton({id:'tell', label:'Tell', command:'tell %n', setId:'trait-communication'});
    const controller = {game:{whoList:[], executeCommand:vi.fn(), parley:{active:true, command:'tell', target:'Friend'}}, communication:{chat:{messages:[]}}} as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileChatPopover controller={controller} tile={{id:'chat', commands:[tell], button:tell} as MobileTerminalTile}
        getTargets={() => []} onQuick={vi.fn()} onPair={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', {name:/Friend/})).toBeTruthy();
    expect(screen.getByRole('button', {name:'Tell'}).getAttribute('aria-pressed')).toBe('true');
});
it('keeps the channel row open when a touch chooses a recipient', () => {
    const tell = createButton({ id:'tell', label:'Tell', command:'tell %n', setId:'trait-communication' });
    const controller = { game:{whoList:[], executeCommand:vi.fn(), setParley:vi.fn()}, communication:{chat:{messages:[]}} } as unknown as ReturnType<typeof useCommandTreeController>;
    const target = {id:'friend', label:'Friend', keyword:'friend', context:'friend', category:'cat-ally', group:'players' as const, scope:'room' as const};
    const close = vi.fn(), pair = vi.fn();
    render(<><button id="mobile-chat-trigger">Chat</button><textarea id="mud-input" /><MobileUtilityPopover panel="chat" onClose={close}>
        <MobileChatPopover controller={controller} tile={{id:'chat', commands:[tell], button:tell} as MobileTerminalTile}
            getTargets={() => [target]} onQuick={vi.fn()} onPair={pair} onClose={close} />
    </MobileUtilityPopover></>);
    fireEvent.click(screen.getByRole('button', {name:'Tell'}));
    document.getElementById('mud-input')!.focus();
    const touch = new MouseEvent('pointerdown', {bubbles:true, cancelable:true});
    Object.defineProperty(touch, 'pointerType', {value:'touch'});
    fireEvent(screen.getByRole('button', {name:'Friend'}), touch);
    expect(pair).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole('group', {name:'Chat commands'})).toBeTruthy();
    expect(screen.getByRole('button', {name:'Friend ▾'})).toBeTruthy();
    const reopen = new MouseEvent('pointerdown', {bubbles:true, cancelable:true});
    Object.defineProperty(reopen, 'pointerType', {value:'touch'});
    fireEvent(screen.getByRole('button', {name:'Friend ▾'}), reopen);
    expect(screen.getByRole('button', {name:'Friend'})).toBeTruthy();
});
it('keeps the channel row visible while choosing a recipient', () => {
    const tell = createButton({ id: 'tell', label: 'Tell', command: 'tell %n', setId: 'trait-communication' });
    const controller = { game: { whoList: [], executeCommand: vi.fn() }, communication: { chat: { messages: [] }, handleCommand: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    const tile = { id: 'chat', commands: [tell], button: tell } as MobileTerminalTile;
    const target = { id: 'friend', label: 'Friend', keyword: 'friend', context: 'friend', category: 'cat-ally', group: 'players' as const, scope: 'room' as const };
    const pair = vi.fn();
    render(<MobileChatPopover controller={controller} tile={tile} getTargets={() => [target]} onQuick={vi.fn()} onPair={pair} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tell' }));
    expect(screen.queryByText('Chat history')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Friend' }));
    expect(pair).toHaveBeenCalledWith(tell, target, expect.anything());
    expect(screen.queryByText('Chat history')).toBeNull();
    expect(screen.getByRole('group', { name:'Chat commands' })).toBeTruthy();
    expect(screen.getByRole('button', { name:'Friend ▾' })).toBeTruthy();
});

it('shows commands from all channel groups together without channel tabs', () => {
    const say = createButton({ id: 'say', label: 'Say', command: 'say', setId: 'trait-communication' });
    const tell = createButton({ id: 'tell', label: 'Tell', command: 'tell %n', setId: 'trait-communication' });
    const yell = createButton({ id: 'yell', label: 'Yell', command: 'yell', setId: 'trait-communication' });
    const act = createButton({ id: 'act', label: 'Act', command: 'act', setId: 'trait-communication' });
    const sing = createButton({ id: 'sing', label: 'Sing', command: 'sing', setId: 'trait-communication' });
    const shout = createButton({ id: 'shout', label: 'Shout', command: 'shout', setId: 'trait-communication' });
    const whisper = createButton({ id: 'whisper', label: 'Whisper', command: 'whisper %n', setId: 'trait-communication' });
    const ask = createButton({ id: 'ask', label: 'Ask', command: 'ask %n', setId: 'trait-communication' });
    const controller = { game: { whoList: [], executeCommand: vi.fn() }, communication: { chat: { messages: [] }, handleCommand: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    const tile = { id: 'chat', commands: [say, tell, yell, act, sing, shout, whisper, ask], button: say } as MobileTerminalTile;
    render(<MobileChatPopover controller={controller} tile={tile} getTargets={() => []} onQuick={vi.fn()} onPair={vi.fn()} onClose={vi.fn()} />);
    const row = screen.getByRole('group', { name: 'Chat commands' });
    expect(row.textContent).toContain('|');
    expect(row.textContent).toContain('Say');
    expect(row.textContent).toContain('Tell');
    expect(row.textContent).toContain('Yell');
    expect(row.textContent).toMatch(/SayAct\s*\|/);
    expect(row.textContent).not.toContain('Sing');
    expect(row.textContent).not.toContain('Shout');
    expect(row.textContent).not.toContain('Whisper');
    expect(row.textContent).not.toContain('Ask');
    expect(screen.queryByRole('tablist')).toBeNull();
});

it('highlights the active composer channel in the command row', () => {
    const say = createButton({ id: 'say', label: 'Say', command: 'say', setId: 'trait-communication' });
    const controller = { game: { whoList: [], executeCommand: vi.fn(), parley: { active: true, command: 'say' } },
        communication: { chat: { messages: [] }, handleCommand: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<MobileChatPopover controller={controller} tile={{ id: 'chat', commands: [say], button: say } as MobileTerminalTile}
        getTargets={() => []} onQuick={vi.fn()} onPair={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Say' }).getAttribute('aria-pressed')).toBe('true');
});

it('keeps input focus and the draft when changing channels', () => {
    const say = createButton({ id: 'say', label: 'Say', command: 'say', setId: 'trait-communication' });
    const controller = { game: { whoList: [], executeCommand: vi.fn() }, communication: { chat: { messages: [] }, handleCommand: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    useInputStore.setState({ input: 'draft message' });
    render(<><textarea id="mud-input" /><MobileChatPopover controller={controller} tile={{ id: 'chat', commands: [say], button: say } as MobileTerminalTile}
        getTargets={() => []} onQuick={() => useInputStore.getState().setInput('')} onPair={vi.fn()} onClose={vi.fn()} /></>);
    const input = document.getElementById('mud-input')!;
    input.focus();
    expect(fireEvent.pointerDown(screen.getByRole('button', { name: 'Say' }), { cancelable: true })).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Say' }));
    expect(document.activeElement).toBe(input);
    expect(useInputStore.getState().input).toBe('draft message');
});

it('selects Tell on touch while the keyboard input is focused', () => {
    const tell = createButton({ id: 'tell', label: 'Tell', command: 'tell %n', setId: 'trait-communication' });
    const setParley = vi.fn();
    const controller = { game: { whoList: [], executeCommand: vi.fn(), setParley }, communication: { chat: { messages: [] }, handleCommand: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<><textarea id="mud-input" /><MobileChatPopover controller={controller} tile={{ id: 'chat', commands: [tell], button: tell } as MobileTerminalTile}
        getTargets={() => []} onQuick={vi.fn()} onPair={vi.fn()} onClose={vi.fn()} /></>);
    document.getElementById('mud-input')!.focus();
    const event = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
    fireEvent(screen.getByRole('button', { name: 'Tell' }), event);
    expect(screen.getByRole('group', { name: 'Tell recipients' })).toBeTruthy();
    expect(setParley.mock.calls[0][0]({ active: true, command: 'say' })).toMatchObject({ active: true, command: 'tell', target: null });
    expect(document.activeElement?.id).toBe('mud-input');
});
