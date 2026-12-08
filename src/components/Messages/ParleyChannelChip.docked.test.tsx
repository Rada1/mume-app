/** @file ParleyChannelChip.docked.test.tsx — Desktop command-bar history and floating channels. */
// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ParleyChannelChip } from './ParleyChannelChip';

vi.mock('../../context/GameContext', () => ({ useGame: () => ({ viewport: { isMobile: false }, roomPlayers: [], roomNpcs: [], groupMembers: [] }) }));
const { setShowChatWindow } = vi.hoisted(() => ({ setShowChatWindow: vi.fn() }));
vi.mock('../../stores/useSettingsStore', () => ({ useSettingsStore: () => ({ setShowChatWindow }) }));
vi.mock('../../hooks/useParleyMobileBounds', () => ({ useParleyMobileBounds: () => null }));
vi.mock('../../utils/inlineActionModel', async importOriginal => ({ ...await importOriginal<typeof import('../../utils/inlineActionModel')>(), getInlineGlowColor: () => '#fff' }));
vi.mock('./ParleyHistory', () => ({ ParleyHistory: ({ onClose }: { onClose: () => void }) => <section aria-label="All communication history"><button onClick={onClose}>Close history</button></section> }));
afterEach(() => { cleanup(); setShowChatWindow.mockClear(); });

// --- Docked history lifecycle ---
it('opens channels without opening chat history', () => {
    const { container } = render(<div className="message-log-docked-input"><ParleyChannelChip command="none" target={null} whoList={[]} iconOnly aboveCommandBar requestWhoList={vi.fn()} onChoose={vi.fn()} /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'Choose chat channel' }));
    expect(setShowChatWindow).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'All communication history' })).toBeNull();
    expect(container.querySelector('.message-log-docked-input > .parley-command-bar-picker')).toBe(screen.getByRole('dialog', { name: 'Communication' }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Communication' })).toBeNull();
    expect(setShowChatWindow).not.toHaveBeenCalled();
});

it('keeps directed channel recipient selection working in the compact picker', () => {
    const onChoose = vi.fn(), requestWhoList = vi.fn();
    render(<div className="message-log-docked-input"><ParleyChannelChip command="none" target={null} whoList={['Elena']} iconOnly aboveCommandBar requestWhoList={requestWhoList} onChoose={onChoose} /></div>);
    fireEvent.click(screen.getByRole('button', { name:'Choose chat channel' }));
    fireEvent.click(screen.getByRole('button', { name:'tell' }));
    expect(requestWhoList).toHaveBeenCalledOnce();
    expect(screen.getByRole('region', { name:'tell recipients' }).nextElementSibling).toBe(screen.getByRole('region', { name:'Communication channels' }));
    expect(screen.getByRole('button', { name:'Group' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name:'Elena' }));
    expect(onChoose).toHaveBeenCalledWith('tell', 'Elena');
    expect(screen.getByRole('region', { name:'Communication channels' })).toBeTruthy();
    expect(screen.queryByRole('region', { name:'tell recipients' })).toBeNull();
    expect(setShowChatWindow).not.toHaveBeenCalled();
});
