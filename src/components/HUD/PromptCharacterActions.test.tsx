// @vitest-environment jsdom
/** @file PromptCharacterActions.test.tsx - Character menu reports. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { PromptCharacterActions } from './PromptCharacterActions';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';

// --- Report dispatch ---
it('runs Info from the character report row', () => {
    const executeCommand = vi.fn();
    const controller = { game: { gameState: 'playing', isSpectateMode: false, executeCommand, triggerHaptic: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<PromptCharacterActions controller={controller} />);
    fireEvent.click(screen.getByRole('button', { name: 'info' }));
    expect(executeCommand).toHaveBeenCalledWith('info');
});

it('opens equipment, group and players from the prompt row', () => {
    const previous = useSettingsStore.getState();
    useSettingsStore.setState({ isRetroMode: true, retroMobileTerminalDeck: true, theme: 'dark', isClassicMode: false });
    const executeCommand = vi.fn();
    const controller = { game: { gameState: 'playing', viewport: { isMobile: true }, executeCommand, triggerHaptic: vi.fn() } } as unknown as ReturnType<typeof useCommandTreeController>;
    render(<PromptCharacterActions controller={controller} />);
    fireEvent.click(screen.getByRole('button', { name: 'equipment' }));
    expect(usePinnedGearReportStore.getState().report).toBe('equipment');
    fireEvent.click(screen.getByRole('button', { name: 'group' }));
    expect(useCommandPanelStore.getState().utilityToggleRequest?.panel).toBe('group');
    fireEvent.click(screen.getByRole('button', { name: 'players' }));
    expect(useCommandPanelStore.getState().utilityToggleRequest?.panel).toBe('players');
    fireEvent.click(screen.getByRole('button', { name: 'nearby' }));
    expect(executeCommand).toHaveBeenCalledWith('where');
    expect(usePinnedGearReportStore.getState().report).toBeNull();
    expect(usePinnedGearReportStore.getState().peopleOpen).toBe(false);
    usePinnedGearReportStore.getState().close();
    useSettingsStore.setState({ isRetroMode: previous.isRetroMode, retroMobileTerminalDeck: previous.retroMobileTerminalDeck, theme: previous.theme, isClassicMode: previous.isClassicMode });
});
