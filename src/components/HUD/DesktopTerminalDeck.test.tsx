/** @file DesktopTerminalDeck.test.tsx - Desktop contextual tile execution and browsing. */
// @vitest-environment jsdom
import React from 'react';
import { render, fireEvent, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DesktopTerminalDeck } from './DesktopTerminalDeck';
import type { CustomButton } from '../../types';
import { createButton } from '../../utils/buttonFactory';
import { useUIStore } from '../../stores/useUIStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { act } from '@testing-library/react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';

// --- Isolate panel requests and character controls from the live session ---
vi.mock('../../hooks/usePanelData', () => ({ usePanelData: () => ({ request: vi.fn() }) }));
vi.mock('./PromptCharacterActions', () => ({ PromptCharacterActions: () => null }));
const mocks = vi.hoisted(() => ({ executePair: vi.fn(), executeQuick: vi.fn(), deck: vi.fn() }));
vi.mock('../../hooks/useMobileTerminalDeck', () => ({ useMobileTerminalDeck: mocks.deck }));
vi.mock('../../hooks/useDesktopTerminalDeckPosition', () => ({ useDesktopTerminalDeckPosition: () => ({ left: 800, top: 12, width: 400 }) }));
vi.mock('./MobileChatPopover', () => ({ MobileChatPopover: () => <div>Desktop chat chooser</div> }));
vi.mock('./DesktopCommandBar', () => ({ DesktopCommandBar: () => <span>Pinned shortcuts</span> }));
vi.mock('./MobileTerminalDeckPicker', () => ({
    MobileTerminalDeckPicker: ({tile, activeGroupId, selectedCommand, onSelectGroup, onSelectCommand, onClose}: {
        tile: {label: string; commands: CustomButton[]}; activeGroupId: string; selectedCommand: CustomButton | null;
        onSelectGroup: (group: string) => void; onSelectCommand: (command: CustomButton | null) => void; onClose: () => void;
    }) => <div><span>{tile.label} actions</span><span data-testid="picker-group">{activeGroupId}</span>
        <span data-testid="picker-command">{selectedCommand?.command}</span>
        <button onClick={() => onSelectGroup('equip')}>Equip filter</button>
        <button onClick={() => onSelectCommand(tile.commands.find(c => c.command === 'wear %n') || null)}>Select Wear</button>
        <button onClick={onClose}>Close picker</button></div>
}));

// --- Desktop deck interaction ---
afterEach(() => { cleanup(); useUIStore.getState().clearObjectSelection(); });
it('executes the contextual target, browses its commands, and returns to the deck', () => {
    const bash = createButton({ id: 'bash', label: 'Bash', command: 'bash %n', setId: 'Warrior' });
    const target = { id: 'orc', label: 'Orc', keyword: 'orc', context: 'orc', group: 'npcs', scope: 'room', category: 'cat-npc' };
    const tile = { id: 'skills', label: 'Skills', accent: '#f87171', button: bash, commands: [bash] };
    const room = { ...tile, id: 'room', label: 'Room', commands: [] };
    mocks.deck.mockReturnValue({
        tiles: [tile, room], allTiles: [tile, room], socialTile: tile,
        suggestedTiles: [{ ...tile, suggestedKey: 'sug-skills', suggestedLabel: 'Skills', suggestedAccent: tile.accent, suggestedCommand: bash, suggestedTarget: target }],
        getTileTargets: () => [target], getValidTargetsForCommand: () => [target], executePair: mocks.executePair, executeQuick: mocks.executeQuick,
    });
    const controller = { game: { characterName: 'tester' }, isHelpMode: false } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<DesktopTerminalDeck controller={controller} tree={{} as ReturnType<typeof useCommandTree>} atShop={false} showMovePad={true} onToggleMovePad={vi.fn()}/>);
    expect(screen.queryByRole('button', { name: /view: look/i })).toBeNull();
    const movementSlot = document.getElementById('desktop-movement-pad-slot')!;
    fireEvent(movementSlot, new Event('mume:desktop-view-browse'));
    expect(screen.getByText('View actions')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Close picker'}));
    const skill = screen.getByRole('button', { name: /skills: bash orc/i });
    fireEvent.click(skill);
    expect(mocks.executePair).toHaveBeenCalledWith(bash, target, expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Browse Skills actions' }));
    expect(screen.getByText('Skills actions')).toBeTruthy();
    expect(document.querySelector('.desktop-terminal-controls')?.hasAttribute('hidden')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Close picker' }));
    expect(screen.getByRole('button', {name: /skills: bash/i})).toBeTruthy();
});

it('restores the inventory command and filter after visiting another tile', () => {
    const drop = createButton({id:'drop', label:'Drop', command:'drop %n', setId:'Move'});
    const wear = createButton({id:'wear', label:'Wear', command:'wear %n', setId:'Move'});
    const inventory = {id:'inventory', label:'Inventory', accent:'#eab308', commands:[drop,wear], button:drop};
    const equipped = {...inventory,id:'equipped',label:'Equipped'};
    mocks.deck.mockReturnValue({
        tiles:[inventory,equipped], allTiles:[inventory,equipped], socialTile:inventory, suggestedTiles:[inventory,equipped].map(tile => ({
            ...tile, suggestedKey: tile.id, suggestedLabel: tile.label, suggestedCommand: drop,
        })),
        getTileTargets:()=>[], getValidTargetsForCommand:()=>[], executePair:mocks.executePair, executeQuick:mocks.executeQuick,
    });
    const controller = {game:{characterName:'tester'}} as unknown as ReturnType<typeof useCommandTreeController>;
    render(<DesktopTerminalDeck controller={controller} tree={{} as ReturnType<typeof useCommandTree>} atShop={false} showMovePad onToggleMovePad={vi.fn()}/>);
    fireEvent.click(screen.getByRole('button',{name:'Browse Inventory actions'}));
    fireEvent.click(screen.getByRole('button',{name:'Equip filter'}));
    fireEvent.click(screen.getByRole('button',{name:'Select Wear'}));
    fireEvent.click(screen.getByRole('button',{name:'Close picker'}));
    fireEvent.click(screen.getByRole('button',{name:'Browse Equipped actions'}));
    expect(screen.getByTestId('picker-group').textContent).toBe('all');
    fireEvent.click(screen.getByRole('button',{name:'Close picker'}));
    fireEvent.click(screen.getByRole('button',{name:'Browse Inventory actions'}));
    expect(screen.getByTestId('picker-group').textContent).toBe('equip');
    expect(screen.getByTestId('picker-command').textContent).toBe('wear %n');
});


it('shows the selected keyword and uses it for an eligible combat tile', () => {
    const hit = createButton({ id: 'hit', label: 'Hit', command: 'hit %n', setId: 'Combat' });
    const orc = { id: 'orc', label: 'an orc', keyword: 'orc', context: 'orc', group: 'npcs', scope: 'room', category: 'cat-npc' };
    const tile = { id: 'fight', label: 'Fight', accent: '#f00', button: hit, commands: [hit] };
    useUIStore.getState().toggleObjectSelection({ id: 'orc', context: 'orc', keyword: 'orc', category: 'cat-npc', accentColor: '#eab308' });
    mocks.deck.mockReturnValue({ abilitySyncStatus: 'ready', syncAbilitiesIfNeeded: () => false, tiles: [tile], socialTile: tile, fixedTiles: [{ ...tile, suggestedKey: 'fixed-fight', suggestedLabel: 'Fight', suggestedCommand: hit }], suggestedTiles: [], getTileTargets: () => [orc], getValidTargetsForCommand: () => [orc], executePair: mocks.executePair, executeQuick: mocks.executeQuick });
    const controller = { game: { characterName: 'tester' }, isHelpMode: false } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<DesktopTerminalDeck controller={controller} tree={{} as ReturnType<typeof useCommandTree>} atShop={false} showMovePad={false} onToggleMovePad={vi.fn()} />);
    expect(screen.getByText('Selected:').textContent).toContain('orc');
    const button = screen.getByRole('button', { name: 'Fight: hit orc' });
    expect(button.querySelector('small span')?.getAttribute('style')).toContain('234, 179, 8');
    fireEvent.click(button);
    expect(mocks.executePair).toHaveBeenCalledWith(hit, orc, expect.anything());
});


it('opens the desktop chat chooser when requested', () => {
    const say = createButton({ id: 'say', label: 'Say', command: 'say', setId: 'Chat' });
    const chat = { id: 'chat', label: 'Chat', accent: '#fff', button: say, commands: [say] };
    mocks.deck.mockReturnValue({ tiles: [chat], socialTile: chat, suggestedTiles: [], getValidTargetsForCommand: () => [], executePair: mocks.executePair, executeQuick: mocks.executeQuick });
    const controller = { game: { characterName: 'tester', whoLines: ['ready'] }, isHelpMode: false } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<DesktopTerminalDeck controller={controller} tree={{} as ReturnType<typeof useCommandTree>} atShop={false} showMovePad={false} onToggleMovePad={vi.fn()} />);
    act(() => useCommandPanelStore.getState().requestUtilityToggle('chat'));
    expect(screen.getByText('Desktop chat chooser')).toBeTruthy();
    act(() => useCommandPanelStore.getState().requestUtilityToggle('chat', true));
    expect(screen.getByText('Desktop chat chooser')).toBeTruthy();
});

it('renders Mount in the fixed core grid and excludes sug-mount from predictions', () => {
    const ride = createButton({ id: 'ride', label: 'Ride', command: 'ride %n', setId: 'Mounts' });
    const mount = { id: 'mount', label: 'Mount', accent: '#44ff70', button: ride, commands: [ride] };
    const fixedMount = { ...mount, suggestedKey: 'fixed-mount', suggestedLabel: 'Mount', suggestedAccent: '#44ff70', suggestedCommand: ride };
    const sugMount = { ...mount, suggestedKey: 'sug-mount', suggestedLabel: 'Mount', suggestedAccent: '#44ff70', suggestedCommand: ride };
    mocks.deck.mockReturnValue({
        abilitySyncStatus: 'ready', syncAbilitiesIfNeeded: () => false,
        tiles: [mount], socialTile: mount, fixedTiles: [fixedMount], suggestedTiles: [sugMount],
        getTileTargets: () => [], getValidTargetsForCommand: () => [], executePair: mocks.executePair, executeQuick: mocks.executeQuick,
    });
    const controller = { game: { characterName: 'tester' }, isHelpMode: false } as unknown as ReturnType<typeof useCommandTreeController>;
    const { container } = render(<DesktopTerminalDeck controller={controller} tree={{} as ReturnType<typeof useCommandTree>} atShop={false} showMovePad={false} onToggleMovePad={vi.fn()} />);
    expect(container.querySelector('.desktop-terminal-grid button.desktop-terminal-tile')?.textContent).toContain('Mount');
    expect(container.querySelector('.desktop-terminal-predictions')).toBeNull();
});
