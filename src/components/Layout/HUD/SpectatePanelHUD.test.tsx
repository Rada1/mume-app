// @vitest-environment jsdom
/**
 * @file SpectatePanelHUD.test.tsx
 * @description Tests for the unified SpectatePanelHUD (perspective toggle, queue, DVR controls).
 */

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SpectatePanelHUD } from './SpectatePanelHUD';
import { useModeStore } from '../../../stores/useModeStore';
import { useMessageStore } from '../../../stores/useMessageStore';

const mocks = vi.hoisted(() => ({
    characterName: 'Pwetzel',
    rotateQueue: vi.fn(),
    removeFromQueue: vi.fn(),
    spectateBuffer: {
        isLive: true,
        isPlaying: true,
        displayCutoff: Date.now(),
        goBack: vi.fn(),
        seekTo: vi.fn(),
        jumpToLive: vi.fn(),
        play: vi.fn(),
        pause: vi.fn(),
    },
}));

vi.mock('../../../context/GameContext', () => ({
    useGame: () => ({
        characterName: mocks.characterName,
        rotateQueue: mocks.rotateQueue,
        removeFromQueue: mocks.removeFromQueue,
    }),
    useUI: () => ({
        spectateBuffer: mocks.spectateBuffer,
    }),
}));

describe('SpectatePanelHUD', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        mocks.spectateBuffer.isLive = true;
        mocks.spectateBuffer.isPlaying = true;
        mocks.spectateBuffer.displayCutoff = Date.now();
        useModeStore.setState({
            isSpectating: false,
            spectateTarget: null,
            spectateQueue: [],
            lastSnoopStartTime: null,
            activeView: 'self',
        });
        useMessageStore.setState({ spectate: [] });
    });

    afterEach(() => {
        cleanup();
    });

    it('renders nothing when not spectating', () => {
        const { container } = render(<SpectatePanelHUD />);
        expect(container.innerHTML).toBe('');
        expect(screen.queryByRole('region', { name: 'Spectate controls' })).toBeNull();
    });

    it('swaps between user view and spectated player view', () => {
        useModeStore.setState({
            isSpectating: true,
            spectateTarget: 'mance',
            spectateQueue: ['mance', 'bilbo'],
            lastSnoopStartTime: Date.now() - 30_000,
            activeView: 'target',
        });

        render(<SpectatePanelHUD />);

        const selfBtn = screen.getByRole('button', { name: 'Pwetzel' });
        const targetBtn = screen.getByRole('button', { name: 'mance' });

        expect(selfBtn.getAttribute('aria-pressed')).toBe('false');
        expect(targetBtn.getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(selfBtn);
        expect(useModeStore.getState().activeView).toBe('self');
        expect(selfBtn.getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(targetBtn);
        expect(useModeStore.getState().activeView).toBe('target');
        expect(targetBtn.getAttribute('aria-pressed')).toBe('true');
    });

    it('renders queue and DVR controls in one panel and keeps view switcher when minimized', () => {
        const now = Date.now();
        useModeStore.setState({
            isSpectating: true,
            spectateTarget: 'mance',
            spectateQueue: ['mance', 'bilbo'],
            lastSnoopStartTime: now - 60_000,
            activeView: 'target',
        });
        useMessageStore.setState({
            spectate: [
                {
                    id: '1',
                    html: 'hello',
                    textRaw: 'hello',
                    type: 'snoop',
                    timestamp: now - 120_000,
                },
            ],
        });

        render(<SpectatePanelHUD />);

        // Queue controls
        fireEvent.click(screen.getByRole('button', { name: /NEXT/i }));
        expect(mocks.rotateQueue).toHaveBeenCalledWith(true);

        fireEvent.click(screen.getByRole('button', { name: 'Stop current spectate target' }));
        expect(mocks.rotateQueue).toHaveBeenCalledWith(false);

        fireEvent.click(screen.getByRole('button', { name: 'Remove bilbo from queue' }));
        expect(mocks.removeFromQueue).toHaveBeenCalledWith('bilbo');

        // DVR controls in the same panel
        fireEvent.click(screen.getByRole('button', { name: '-30s' }));
        expect(mocks.spectateBuffer.goBack).toHaveBeenCalledWith(30_000);

        // Minimize collapses queue & DVR but keeps perspective switcher
        fireEvent.click(screen.getByRole('button', { name: 'Minimize spectate controls' }));
        expect(screen.queryByText('Next in Queue')).toBeNull();
        expect(screen.queryByRole('button', { name: '-30s' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Pwetzel' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'mance' })).toBeTruthy();
    });

    it('shows Play/Pause and jump-to-LIVE when rewound', () => {
        const now = Date.now();
        mocks.spectateBuffer.isLive = false;
        mocks.spectateBuffer.isPlaying = false;
        mocks.spectateBuffer.displayCutoff = now - 45_000;

        useModeStore.setState({
            isSpectating: true,
            spectateTarget: 'mance',
            spectateQueue: [],
            lastSnoopStartTime: now - 60_000,
            activeView: 'target',
        });
        useMessageStore.setState({
            spectate: [
                {
                    id: '1',
                    html: 'hello',
                    textRaw: 'hello',
                    type: 'snoop',
                    timestamp: now - 120_000,
                },
            ],
        });

        render(<SpectatePanelHUD />);

        fireEvent.click(screen.getByRole('button', { name: /Play/i }));
        expect(mocks.spectateBuffer.play).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /LIVE/i }));
        expect(mocks.spectateBuffer.jumpToLive).toHaveBeenCalledTimes(1);
    });
});
