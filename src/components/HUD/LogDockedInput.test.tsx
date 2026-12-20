// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { LogDockedInput } from './LogDockedInput';
import { useChatComposerRequestStore } from '../../stores/useChatComposerRequestStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useInputStore } from '../../stores/useInputStore';
import { useMessageStore } from '../../stores/useMessageStore';
import { useSocialQuickStore } from '../../stores/useSocialQuickStore';
import { useUIStore } from '../../stores/useUIStore';
import { useChatQuickStore } from '../../stores/useChatQuickStore';
import { getChatChannelColor } from '../../utils/chatWindowUtils';

const mockUseGame = vi.fn();
const mockUseUI = vi.fn();
const mockUseVitals = vi.fn();
const mockUseMapper = vi.fn();

vi.mock('../../context/GameContext', () => ({
    useGame: () => mockUseGame(),
    useUI: () => mockUseUI(),
    useVitals: () => mockUseVitals()
}));

vi.mock('../../context/useMapper', () => ({
    useMapper: () => mockUseMapper()
}));
vi.mock('../../hooks/useRoomDrinkWater', () => ({ useRoomDrinkWater: () => false }));

vi.mock('../../stores/useRoomStore', () => ({
    useRoomStore: (selector?: (state: { chars: object; items: object; roomNum: number; roomName: string; roomZone: string; roomDesc: string; rawExits: object }) => unknown) => {
        const state = { chars: {}, items: [], roomNum: 0, roomName: '', roomZone: '', roomDesc: '', rawExits: {} };
        return selector ? selector(state) : state;
    }
}));

vi.mock('../../stores/useCombatStore', () => ({
    useCombatStore: (selector: any) => selector({ target: null, opponentId: null, opponentName: null })
}));

vi.mock('../Combat/OpponentRechargeTimer', () => ({
    default: () => <div data-testid="opponent-recharge-timer" />
}));

vi.mock('./ActionTimerDisplay', () => ({
    ActionTimerDisplay: () => <div data-testid="action-timer-display" />
}));

vi.mock('../Controls/CommandSuggestionPopup', () => ({
    CommandSuggestionPopup: (props: any) => (
        <div data-testid="mock-suggestion-popup" data-placement={props.placement} />
    )
}));

vi.mock('../Messages/TokenRenderer', () => ({ TokenRenderer: () => <span /> }));

describe('LogDockedInput', () => {
    const originalDeck = useSettingsStore.getState().retroMobileTerminalDeck;
    beforeEach(() => {
        useSettingsStore.setState({ retroMobileTerminalDeck: false });
        vi.clearAllMocks();
        vi.stubGlobal('matchMedia', () => ({ matches: false }));
        mockUseGame.mockReturnValue({
            viewport: { isMobile: false, isLandscape: false },
            gameState: 'playing',
            input: '',
            setInput: vi.fn(),
            commandPreview: '',
            isPasswordMode: false,
            executeCommand: vi.fn(),
            handleSend: vi.fn(),
            parley: { active: false, command: 'none', target: null },
            setParley: vi.fn(),
            characterClass: 'mage',
            abilities: {}
        });
        mockUseUI.mockReturnValue({
            accountState: { stage: 'playing' },
            displayInventoryLines: [],
            displayEqLines: []
        });
        mockUseVitals.mockReturnValue({
            stats: { conditions: {} }
        });
        mockUseMapper.mockReturnValue({
            setActiveMapFilter: vi.fn(),
            setMapSearchQuery: vi.fn()
        });
        useInputStore.setState({ input: '', history: [], historyIndex: -1, tempInput: '' });
    });

    afterEach(() => {
        cleanup();
        useUIStore.setState({ selectedTarget: null });
        useSettingsStore.setState({ retroMobileTerminalDeck: originalDeck });
        useMessageStore.setState({ userChat: [], spectateChat: [] });
        vi.unstubAllGlobals();
    });

    it('places desktop play suggestions above and beside the command bar', () => {
        render(
            <LogDockedInput handleSend={vi.fn()} />
        );

        expect(document.getElementById('mud-input')).toBeTruthy();
        expect(screen.getByRole('button', { name: /send/i })).toBeTruthy();
        const popup = screen.getByTestId('mock-suggestion-popup');
        expect(popup.getAttribute('data-placement')).toBe('top');
    });

    it('keeps the remembered chat label and color in sync when chat is inactive', () => {
        useSettingsStore.setState({ retroMobileTerminalDeck: true });
        mockUseGame.mockReturnValue({ ...mockUseGame(), viewport: { isMobile: true, isLandscape: false }, characterName: 'ColorTest' });
        useChatQuickStore.getState().remember('colortest', { command: 'narrate', target: null });
        render(<LogDockedInput handleSend={vi.fn()} />);
        const chat = screen.getByRole('button', { name: 'chat' });
        expect(chat.textContent).toBe('narrate');
        expect(chat.style.getPropertyValue('--chat-shortcut-color')).toBe(getChatChannelColor('narrate'));
        act(() => useChatQuickStore.getState().remember('colortest', { command: 'say', target: null }));
        expect(chat.textContent).toBe('say');
        expect(chat.style.getPropertyValue('--chat-shortcut-color')).toBe(getChatChannelColor('say'));
    });

    it('places the mobile busy cancel control over the command form and sends a newline', () => {
        const executeCommand = vi.fn();
        mockUseGame.mockReturnValue({...mockUseGame(), viewport:{isMobile:true,isLandscape:false}, executeCommand});
        mockUseVitals.mockReturnValue({stats:{conditions:{waiting:true}}});
        render(<LogDockedInput handleSend={vi.fn()} />);
        const cancel = screen.getByRole('button', {name:'Cancel current action'});
        expect(cancel.closest('form')?.classList.contains('docked-input-form')).toBe(true);
        fireEvent.click(cancel);
        expect(executeCommand).toHaveBeenCalledWith('', false, false, false);
    });

    it('shows social shortcuts beside the playing input and sends a selected social', () => {
        const execute = vi.fn();
        mockUseGame.mockReturnValue({ ...mockUseGame(), executeCommand: execute });
        render(<LogDockedInput handleSend={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: /Social actions: tap/i }));
        fireEvent.click(screen.getByRole('button', { name: 'up: nod' }));
        expect(execute).toHaveBeenCalledWith('nod', false, false, false, false, { shouldFocus: false });
    });

    it('persists a social assigned to a swipe slot', () => {
        useSocialQuickStore.setState({ characters: {} });
        render(<LogDockedInput handleSend={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: /Social actions: tap/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Edit social swipes' }));
        fireEvent.click(screen.getByRole('button', { name: 'up: nod' }));
        fireEvent.click(screen.getByRole('button', { name: 'Laugh' }));
        expect(screen.getByRole('button', { name: 'up: laugh' })).toBeTruthy();
        expect(useSocialQuickStore.getState().characters[''].up).toBe('laugh');
        useSocialQuickStore.setState({ characters: {} });
    });

    it('passes placement="top" when on mobile', () => {
        mockUseGame.mockReturnValue({
            viewport: { isMobile: true, isLandscape: false },
            gameState: 'playing',
            input: '',
            setInput: vi.fn(),
            commandPreview: '',
            isPasswordMode: false,
            executeCommand: vi.fn(),
            handleSend: vi.fn(),
            parley: { active: false, command: 'none', target: null },
            setParley: vi.fn(),
            characterClass: 'mage',
            abilities: {}
        });

        render(
            <LogDockedInput handleSend={vi.fn()} />
        );

        const popup = screen.getByTestId('mock-suggestion-popup');
        expect(popup.getAttribute('data-placement')).toBe('top');
    });

    it('hides only the idle chat shortcut in the mobile terminal deck', () => {
        const { isRetroMode, retroMobileTerminalDeck, theme, isClassicMode } = useSettingsStore.getState();
        useSettingsStore.setState({ isRetroMode: true, retroMobileTerminalDeck: true, theme: 'dark', isClassicMode: false });
        try {
            mockUseGame.mockReturnValue({ ...mockUseGame(), viewport: { isMobile: true, isLandscape: false }, whoList: [] });
            const { rerender } = render(<LogDockedInput handleSend={vi.fn()} />);
            expect(screen.queryByRole('button', { name: 'Choose chat channel' })).toBeNull();
            mockUseGame.mockReturnValue({ ...mockUseGame(), parley: { active: true, command: 'say', target: null } });
            rerender(<LogDockedInput handleSend={vi.fn()} />);
            expect(screen.queryByRole('button', { name: 'Chat channel: say' })).toBeNull();
            expect(screen.getByRole('button', { name: 'chat' })).toBeTruthy();
        } finally {
            useSettingsStore.setState({ isRetroMode, retroMobileTerminalDeck, theme, isClassicMode });
        }
    });

    it.each([
        ['Retro', true, true, 'dark', false, true],
        ['Regular', false, false, 'dark', false, true],
        ['Obsidian', false, true, 'dark', false, false],
        ['Light', false, false, 'light', false, false],
        ['Classic', false, false, 'dark', true, true],
    ] as const)('opens chat with Say and focuses the command input in %s', (_, retro, obsidian, palette, classic, mobile) => {
        const { isRetroMode, isObsidianMode, retroMobileTerminalDeck, theme, isClassicMode } = useSettingsStore.getState();
        useSettingsStore.setState({ isRetroMode: retro, isObsidianMode: obsidian, retroMobileTerminalDeck: true, theme: palette, isClassicMode: classic });
        const setParley = vi.fn();
        try {
            mockUseGame.mockReturnValue({ ...mockUseGame(), viewport: { isMobile: mobile, isLandscape: false }, setParley, whoList: [] });
            render(<LogDockedInput handleSend={vi.fn()} />);
            fireEvent.click(screen.getByRole('button', { name: 'chat' }));
            expect(setParley.mock.calls[0][0]({ active: false, command: 'none', target: 'someone' }))
                .toMatchObject({ active: true, mode: 'parley', command: 'say', target: null });
            expect(document.activeElement).toBe(document.getElementById('mud-input'));
        } finally { useSettingsStore.setState({ isRetroMode, isObsidianMode, retroMobileTerminalDeck, theme, isClassicMode }); }
    });

    it('clears active parley mode when the mobile keyboard closes', () => {
        const setParley = vi.fn();
        const baseGame = {
            ...mockUseGame(),
            setParley,
            parley: { active: true, mode: 'parley', command: 'say', target: null, message: '' },
            whoList: [],
        };
        mockUseGame.mockReturnValue({ ...baseGame, viewport: { isMobile: true, isLandscape: false, isKeyboardOpen: true } });
        const { rerender } = render(<LogDockedInput handleSend={vi.fn()} />);
        expect(setParley).not.toHaveBeenCalled();

        mockUseGame.mockReturnValue({ ...baseGame, viewport: { isMobile: true, isLandscape: false, isKeyboardOpen: false } });
        rerender(<LogDockedInput handleSend={vi.fn()} />);
        expect(setParley).toHaveBeenCalledTimes(1);
        expect(setParley.mock.calls[0][0](baseGame.parley))
            .toMatchObject({ active: false, mode: 'command', command: 'none', target: null, message: '' });
    });

    it('opens chat channels from the command bar and prepares the selected composer', () => {
        const setParley = vi.fn();
        mockUseGame.mockReturnValue({ ...mockUseGame(), setParley, whoList: [] });
        useInputStore.setState({ input: 'hello there' });
        render(<LogDockedInput handleSend={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Choose chat channel' }));
        fireEvent.click(screen.getByRole('button', { name: 'say' }));
        const update = setParley.mock.calls[0][0];
        expect(update({ active: false, mode: 'command', command: 'none', target: null, message: '' }))
            .toMatchObject({ active: true, mode: 'parley', command: 'say', target: null });
        expect(useInputStore.getState().input).toBe('hello there');
    });

    it('prepares the desktop command bar from a chat history reply', () => {
        const setParley = vi.fn();
        mockUseGame.mockReturnValue({ ...mockUseGame(), setParley, whoList: [] });
        render(<LogDockedInput handleSend={vi.fn()} />);
        act(() => useChatComposerRequestStore.getState().requestComposer('tell', 'Sauron', 'My draft'));

        const update = setParley.mock.calls[0][0];
        expect(update({ active: false, mode: 'command', command: 'none', target: null, message: '' }))
            .toMatchObject({ active: true, mode: 'parley', command: 'tell', target: 'Sauron' });
        expect(useInputStore.getState().input).toBe('My draft');
        expect(useChatComposerRequestStore.getState().request).toBeNull();
    });

    it('shows combined history on mobile and keeps it open when choosing a channel', () => {
        mockUseGame.mockReturnValue({ ...mockUseGame(), viewport: { isMobile: true, isLandscape: true }, whoList: [] });
        render(<><div className="desktop-center-column" /><div className="mobile-command-column"><LogDockedInput handleSend={vi.fn()} /></div></>);
        fireEvent.click(screen.getByRole('button', { name: 'Choose chat channel' }));
        const popover = screen.getByRole('dialog', { name: 'Communication' });
        expect(popover.classList.contains('is-mobile')).toBe(true);
        expect(popover.classList.contains('is-split')).toBe(true);
        expect(screen.getByRole('region', { name: 'All communication history' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'say' }));
        expect(screen.getByRole('dialog', { name: 'Communication' })).toBeTruthy();
    });

    it('chooses a room recipient for a directed chat channel', () => {
        const setParley = vi.fn();
        mockUseGame.mockReturnValue({ ...mockUseGame(), setParley, whoList: [], roomNpcs: [{ id: 7, name: 'pack horse', type: 'npc' }] });
        render(<LogDockedInput handleSend={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Choose chat channel' }));
        fireEvent.click(screen.getByRole('button', { name: /whisper/ }));
        fireEvent.click(screen.getByRole('button', { name: 'pack horse' }));
        const update = setParley.mock.calls[0][0];
        expect(update({ active: false, mode: 'command', command: 'none', target: null, message: '' }))
            .toMatchObject({ active: true, mode: 'parley', command: 'whisper', target: 'horse' });
    });

    it('prepares a reply to a mobile history message without closing the popover', () => {
        const setParley = vi.fn();
        mockUseGame.mockReturnValue({ ...mockUseGame(), viewport: { isMobile: true, isLandscape: true }, setParley, whoList: [] });
        useMessageStore.setState({ userChat: [{ id: 'tell-1', html: '', textRaw: 'Hello', type: 'comm', timestamp: Date.now(), isComm: true, replyCommand: 'tell', commSender: 'Sauron', commText: 'Hello' }] });
        render(<><div className="desktop-center-column" /><div className="mobile-command-column"><LogDockedInput handleSend={vi.fn()} /></div></>);
        fireEvent.click(screen.getByRole('button', { name: 'Choose chat channel' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reply to Sauron on tell' }));
        const update = setParley.mock.calls[0][0];
        expect(update({ active: false, mode: 'command', command: 'none', target: null, message: '' }))
            .toMatchObject({ active: true, mode: 'parley', command: 'tell', target: 'Sauron' });
        expect(screen.getByRole('dialog', { name: 'Communication' })).toBeTruthy();
    });

    it('shows the global target control and opens its editor when tapped', () => {
        render(<LogDockedInput handleSend={vi.fn()} />);

        fireEvent.click(screen.getByRole('button', { name: 'Choose a room target' }));
        fireEvent.click(screen.getByRole('button', { name: 'Enter target manually…' }));

        expect(screen.getByRole('textbox', { name: 'Edit global target' })).toBeTruthy();
    });

    it('sets the selected entity as the target from the command bar', () => {
        const setTarget = vi.fn();
        mockUseGame.mockReturnValue({ ...mockUseGame(), setTarget });
        useUIStore.setState({ selectedTarget: { id: 'orc', category: 'cat-enemy', context: '2.orc' } });
        render(<LogDockedInput handleSend={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Choose a room target' }));
        expect(setTarget).toHaveBeenCalledWith('2.orc');
        expect(screen.queryByRole('button', { name: 'Enter target manually.' })).toBeNull();
    });

    it('routes /find queries to map search instead of sending them to the game', () => {
        const setActiveMapFilter = vi.fn();
        const setMapSearchQuery = vi.fn();
        const handleSend = vi.fn();
        mockUseMapper.mockReturnValue({ setActiveMapFilter, setMapSearchQuery });
        render(<LogDockedInput handleSend={handleSend} />);

        const input = document.getElementById('mud-input') as HTMLInputElement;
        fireEvent.change(input, { target: { value: '/find herb' } });
        fireEvent.submit(input.closest('form') as HTMLFormElement);

        expect(setActiveMapFilter).toHaveBeenCalledWith(null);
        expect(setMapSearchQuery).toHaveBeenCalledWith('herb');
        expect(handleSend).not.toHaveBeenCalled();
        expect(useInputStore.getState().input).toBe('');
        expect(useInputStore.getState().history).toEqual(['/find herb']);
    });

    it('keeps /find in the command bar when no search query was entered', () => {
        const handleSend = vi.fn();
        render(<LogDockedInput handleSend={handleSend} />);

        const input = document.getElementById('mud-input') as HTMLInputElement;
        fireEvent.change(input, { target: { value: '/find' } });
        fireEvent.submit(input.closest('form') as HTMLFormElement);

        expect(useInputStore.getState().input).toBe('/find ');
        expect(handleSend).not.toHaveBeenCalled();
    });

    it.each([false, true])('preserves the mobile keyboard state when sending (open: %s)', keyboardOpen => {
        mockUseGame.mockReturnValue({ ...mockUseGame(), viewport: { isMobile: true, isLandscape: false, isKeyboardOpen: keyboardOpen } });
        const handleSend = vi.fn();
        render(<LogDockedInput handleSend={handleSend} />);
        const input = document.getElementById('mud-input') as HTMLTextAreaElement;
        if (keyboardOpen) input.focus();
        const send = screen.getByRole('button', { name: 'Send command' });
        const allowed = fireEvent.pointerDown(send, { cancelable: true });
        expect(allowed).toBe(!keyboardOpen);
        fireEvent.click(send);
        expect(handleSend).toHaveBeenCalled();
        expect(document.activeElement === input).toBe(keyboardOpen);
    });

    it('keeps the mobile command input focused when tapping repeat while the keyboard is open', () => {
        const executeCommand = vi.fn();
        const triggerHaptic = vi.fn();
        mockUseGame.mockReturnValue({
            ...mockUseGame(),
            viewport: { isMobile: true, isLandscape: false },
            executeCommand,
            triggerHaptic
        });

        render(<LogDockedInput handleSend={vi.fn()} />);

        const input = document.getElementById('mud-input') as HTMLTextAreaElement;
        const repeatButton = screen.getByRole('button', { name: 'Repeat last command' });
        input.focus();
        expect(document.activeElement).toBe(input);

        const pointerDownNotCancelled = fireEvent.pointerDown(repeatButton);
        const mouseDownNotCancelled = fireEvent.mouseDown(repeatButton);
        expect(pointerDownNotCancelled).toBe(false);
        expect(mouseDownNotCancelled).toBe(false);

        // Even if a mobile browser blurs before click, click restores focus.
        input.blur();
        fireEvent.click(repeatButton);

        expect(triggerHaptic).toHaveBeenCalledWith(20);
        expect(executeCommand).toHaveBeenCalledWith('!', false, false, true, false, { shouldFocus: true });
        expect(document.activeElement).toBe(input);
    });

    it('does not focus the mobile command input when tapping repeat while the keyboard is closed', () => {
        const executeCommand = vi.fn();
        mockUseGame.mockReturnValue({
            ...mockUseGame(),
            viewport: { isMobile: true, isLandscape: false },
            executeCommand
        });

        render(<LogDockedInput handleSend={vi.fn()} />);

        const input = document.getElementById('mud-input') as HTMLTextAreaElement;
        const repeatButton = screen.getByRole('button', { name: 'Repeat last command' });
        expect(document.activeElement).not.toBe(input);

        const pointerDownNotCancelled = fireEvent.pointerDown(repeatButton);
        const mouseDownNotCancelled = fireEvent.mouseDown(repeatButton);
        expect(pointerDownNotCancelled).toBe(true);
        expect(mouseDownNotCancelled).toBe(true);

        fireEvent.click(repeatButton);

        expect(executeCommand).toHaveBeenCalledWith('!', false, false, true, false, undefined);
        expect(document.activeElement).not.toBe(input);
    });
});
