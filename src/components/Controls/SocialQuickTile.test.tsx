// @vitest-environment jsdom
/** @file SocialQuickTile.test.tsx — Verify 8-direction grid, hold/long-swipe reveal, and last-action tap. */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialQuickTile } from './SocialQuickTile';
import { useSocialQuickStore } from '../../stores/useSocialQuickStore';
import { useRoomStore } from '../../stores/useRoomStore';

describe('SocialQuickTile', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        useSocialQuickStore.setState({ characters: {}, lastActions: {} });
        useRoomStore.setState({ chars: {}, items: [] });
        HTMLElement.prototype.setPointerCapture = vi.fn();
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('executes the last action on short tap and updates it after an 8-way swipe', () => {
        const execute = vi.fn();
        render(<SocialQuickTile execute={execute} character="bilbo" />);
        const tile = screen.getByRole('button', { name: /Social actions/i });

        // Short tap runs default last action (smile)
        fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerUp(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        expect(execute).toHaveBeenLastCalledWith('smile');

        // Quick diagonal swipe (NE -> thank)
        fireEvent.pointerDown(tile, { button: 0, pointerId: 2, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(tile, { button: 0, pointerId: 2, clientX: 130, clientY: 70 });
        fireEvent.pointerUp(tile, { button: 0, pointerId: 2, clientX: 130, clientY: 70 });
        expect(execute).toHaveBeenLastCalledWith('thank');

        // Next short tap now runs 'thank'
        fireEvent.pointerDown(tile, { button: 0, pointerId: 3, clientX: 100, clientY: 100 });
        fireEvent.pointerUp(tile, { button: 0, pointerId: 3, clientX: 100, clientY: 100 });
        expect(execute).toHaveBeenLastCalledWith('thank');
    });

    it('reveals the 8-direction grid on hold or long swipe and executes on release', () => {
        const execute = vi.fn();
        render(<SocialQuickTile execute={execute} character="frodo" />);
        const tile = screen.getByRole('button', { name: /Social actions/i });

        // Long swipe NW (raise hand) reveals grid while held
        fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(tile, { button: 0, pointerId: 1, clientX: 70, clientY: 70 });
        act(() => vi.advanceTimersByTime(220));

        const grid = screen.getByLabelText('Swipe directions');
        expect(grid.querySelectorAll('button')).toHaveLength(9);
        expect(screen.getByRole('button', { name: 'nw: raise hand' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'se: apologise' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Tap: smile' }).querySelector('svg')).not.toBeNull();

        // Release executes NW and updates tap action
        fireEvent.pointerUp(tile, { button: 0, pointerId: 1, clientX: 70, clientY: 70 });
        expect(execute).toHaveBeenLastCalledWith('raise hand');
        expect(tile.textContent).toContain('raise hand');
    });

    it('hides targets while a targetless social is selected', () => {
        useRoomStore.setState({ chars: { 1: { id: 1, name: 'Gandalf', type: 'player' } as never } });
        render(<SocialQuickTile execute={vi.fn()} character="frodo" />);
        const tile = screen.getByRole('button', { name: /Social actions/i });
        fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        act(() => vi.advanceTimersByTime(220));
        expect(screen.getByRole('group', { name: 'smile targets' })).toBeTruthy();
        const nwButton = screen.getByRole('button', { name: /nw: raise hand/i });
        const origElementFromPoint = document.elementFromPoint;
        document.elementFromPoint = () => nwButton;
        try {
            fireEvent.pointerMove(tile, { button: 0, pointerId: 1, clientX: 70, clientY: 70 });
        } finally {
            document.elementFromPoint = origElementFromPoint;
        }
        expect(screen.queryByRole('group', { name: 'smile targets' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Gandalf' })).toBeNull();
    });

    it('switches between theme filters in the filter row and executes filtered socials', () => {
        const execute = vi.fn();
        render(<SocialQuickTile execute={execute} character="sam" />);
        const tile = screen.getByRole('button', { name: /Social actions/i });

        // Hold in center to open picker
        fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        act(() => vi.advanceTimersByTime(220));
        fireEvent.pointerUp(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });

        // Switch to Happy filter
        fireEvent.click(screen.getByRole('button', { name: 'Happy' }));
        fireEvent.click(screen.getByRole('button', { name: 'cheer' }));
        expect(execute).toHaveBeenLastCalledWith('cheer');
        expect(tile.textContent).toContain('cheer');
    });

    it('shows targets and gives feedback for targeted commands like point', () => {
        const execute = vi.fn();
        const haptic = vi.fn();
        useRoomStore.setState({ chars: { 1: { id: 1, name: 'Gandalf', short: 'Gandalf', type: 'player' } as never },
            items: [{ id: 'lamp', name: 'a brass lamp', keyword: 'lamp', type: 'object' }] });
        render(<SocialQuickTile execute={execute} haptic={haptic} character="pippin" />);
        const tile = screen.getByRole('button', { name: /Social actions/i });

        fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        act(() => vi.advanceTimersByTime(220));
        fireEvent.pointerUp(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });

        fireEvent.click(screen.getByRole('button', { name: 'Signals' }));
        fireEvent.click(screen.getByRole('button', { name: 'point' }));
        expect(execute).not.toHaveBeenCalled();

        const targetMenu = screen.getByRole('group', { name: 'point targets' });
        expect(targetMenu).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Self' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'north' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'a brass lamp' })).toBeTruthy();
        expect(haptic).toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Gandalf' }));
        expect(execute).toHaveBeenLastCalledWith('point gandalf');
    });

    it('cancels a held swipe without sending a social', () => {
        const execute = vi.fn();
        render(<SocialQuickTile execute={execute} character="sam" />);
        const tile = screen.getByRole('button', { name: /Social actions/i });
        fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(tile, { button: 0, pointerId: 1, clientX: 130, clientY: 100 });
        act(() => vi.advanceTimersByTime(220));
        const cancel = screen.getByRole('button', { name: 'Cancel social' });
        Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => cancel });
        fireEvent.pointerMove(tile, { button: 0, pointerId: 1, clientX: 150, clientY: 50 });
        fireEvent.pointerUp(tile, { button: 0, pointerId: 1, clientX: 150, clientY: 50 });
        expect(execute).not.toHaveBeenCalled();
        expect(screen.queryByRole('group', { name: 'Social actions' })).toBeNull();
    });
});
