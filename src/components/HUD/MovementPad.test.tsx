// @vitest-environment jsdom
/**
 * @file MovementPad.test.tsx
 * @description Unit tests for MovementPad exit dimming and manual movement command feedback.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { MovementPad } from './MovementPad';
import { useRoomStore } from '../../stores/useRoomStore';
import { useUIStore } from '../../stores/useUIStore';

vi.mock('../../context/GameContext', () => ({
    useGame: () => ({
        executeCommand: vi.fn(),
        triggerHaptic: vi.fn()
    }),
    useCommandDispatch: () => ({
        executeCommand: vi.fn(),
        triggerHaptic: vi.fn()
    })
}));

describe('MovementPad Component', () => {
    it('routes map Flee and door actions through the supplied execution handler', () => {
        useRoomStore.setState({exits:['n'], rawExits:{n:{hasDoor:true, closed:true}}});
        const onCommand=vi.fn();
        render(<MovementPad layout="map" onCommand={onCommand}/>);
        fireEvent.click(screen.getByRole('button', {name:'Flee'}));
        expect(onCommand).toHaveBeenLastCalledWith('flee', expect.anything());
        fireEvent.click(screen.getByRole('button', {name:'open north exit'}));
        expect(onCommand).toHaveBeenLastCalledWith('open exit n', expect.anything());
    });
    beforeEach(() => {
        vi.useFakeTimers();
        useRoomStore.setState({
            exits: [],
            rawExits: {}
        });
    });

    afterEach(() => {
        vi.runOnlyPendingTimers();
        vi.useRealTimers();
        document.body.innerHTML = '';
    });

    it('uses explicit browse clicks without triggering movement or hover menus', () => {
        useRoomStore.setState({exits:['n']});
        const onCommand = vi.fn(), onDirectionBrowse = vi.fn();
        render(<MovementPad layout="menu" onCommand={onCommand} onDirectionBrowse={onDirectionBrowse}/>);
        const browse = screen.getByRole('button', {name:'Browse North actions'});
        fireEvent.pointerEnter(browse, {pointerType:'mouse'});
        expect(onDirectionBrowse).not.toHaveBeenCalled();
        fireEvent.click(browse);
        expect(onDirectionBrowse).toHaveBeenCalledWith('n', browse);
        expect(onCommand).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', {name:/^North/}));
        expect(onCommand).toHaveBeenCalledWith('n', expect.anything());
    });

    it('dims non-valid movement directions when room has specific exits', () => {
        // Room only has North and West exits
        useRoomStore.setState({
            exits: ['n', 'w'],
            rawExits: { n: 100, w: 101 }
        });

        render(<MovementPad />);

        const northBtn = screen.getByRole('button', { name: /North/i });
        const westBtn = screen.getByRole('button', { name: /West/i });
        const southBtn = screen.getByRole('button', { name: /South/i });
        const eastBtn = screen.getByRole('button', { name: /East/i });
        const upBtn = screen.getByRole('button', { name: /Up/i });
        const downBtn = screen.getByRole('button', { name: /Down/i });
        const lookBtn = screen.getByRole('button', { name: /Look/i });
        const exitsBtn = screen.getByRole('button', { name: /Exits/i });
        const mapBtn = screen.getByRole('button', { name: /Map/i });

        // Valid movement directions
        expect(northBtn.classList.contains('is-valid-exit')).toBe(true);
        expect(northBtn.classList.contains('is-dimmed')).toBe(false);
        expect(westBtn.classList.contains('is-valid-exit')).toBe(true);
        expect(westBtn.classList.contains('is-dimmed')).toBe(false);

        // Non-valid movement directions should be dimmed
        expect(southBtn.classList.contains('is-dimmed')).toBe(true);
        expect(southBtn.classList.contains('is-no-exit')).toBe(true);
        expect(eastBtn.classList.contains('is-dimmed')).toBe(true);
        expect(eastBtn.classList.contains('is-no-exit')).toBe(true);
        expect(upBtn.classList.contains('is-dimmed')).toBe(true);
        expect(upBtn.classList.contains('is-no-exit')).toBe(true);
        expect(downBtn.classList.contains('is-dimmed')).toBe(true);
        expect(downBtn.classList.contains('is-no-exit')).toBe(true);

        // Actions are not movement directions and should never be dimmed
        expect(lookBtn.classList.contains('is-dimmed')).toBe(false);
        expect(exitsBtn.classList.contains('is-dimmed')).toBe(false);
        expect(mapBtn.classList.contains('is-dimmed')).toBe(false);
        expect(screen.queryByRole('button', { name: /Scan/i })).toBeNull();
    });

    it('marks closed doors without dimming their direction', () => {
        // Room has North (closed door) and South (open exit)
        useRoomStore.setState({
            exits: ['n', 's'],
            rawExits: {
                n: { closed: true, flags: ['closed', 'door'] },
                s: { closed: false, flags: ['door'] }
            }
        });

        render(<MovementPad />);

        const northBtn = screen.getByRole('button', { name: /North/i });
        const southBtn = screen.getByRole('button', { name: /South/i });

        // Closed doors stay visible; missing exits alone are dimmed.
        expect(northBtn.classList.contains('is-dimmed')).toBe(false);
        expect(northBtn.classList.contains('is-closed-door')).toBe(true);
        expect(northBtn.getAttribute('title')).toContain('Closed door');

        // South is open -> valid exit
        expect(southBtn.classList.contains('is-valid-exit')).toBe(true);
        expect(southBtn.classList.contains('is-dimmed')).toBe(false);
        expect(southBtn.classList.contains('is-open-door')).toBe(true);
    });

    it('flashes visual feedback button when mume:movement-command-press event is dispatched', () => {
        render(<MovementPad />);

        const northBtn = screen.getByRole('button', { name: /North/i });
        const westBtn = screen.getByRole('button', { name: /West/i });

        expect(northBtn.classList.contains('is-key-pressed')).toBe(false);
        expect(westBtn.classList.contains('is-key-pressed')).toBe(false);

        // Dispatch movement command press event for 'n' (e.g. user typed "north")
        act(() => {
            window.dispatchEvent(new CustomEvent('mume:movement-command-press', { detail: { cmd: 'n' } }));
        });

        expect(northBtn.classList.contains('is-key-pressed')).toBe(true);
        expect(westBtn.classList.contains('is-key-pressed')).toBe(false);

        // Advance timers to clear flash
        act(() => {
            vi.advanceTimersByTime(150);
        });

        expect(northBtn.classList.contains('is-key-pressed')).toBe(false);

        // Dispatch movement command press event for 'w' (e.g. user typed "west")
        act(() => {
            window.dispatchEvent(new CustomEvent('mume:movement-command-press', { detail: { cmd: 'w' } }));
        });

        expect(westBtn.classList.contains('is-key-pressed')).toBe(true);
        expect(northBtn.classList.contains('is-key-pressed')).toBe(false);

        act(() => {
            vi.advanceTimersByTime(150);
        });

        expect(westBtn.classList.contains('is-key-pressed')).toBe(false);
    });
    it('does not flash map buttons for typed directions, while clicks still flash them', () => {
        render(<MovementPad layout="map" />);

        const westBtn = screen.getByRole('button', { name: /West/i });
        act(() => {
            window.dispatchEvent(new CustomEvent('mume:movement-command-press', { detail: { cmd: 'w' } }));
        });
        expect(westBtn.classList.contains('is-key-pressed')).toBe(false);

        act(() => westBtn.click());
        expect(westBtn.classList.contains('is-key-pressed')).toBe(true);
    });
    it('does not publish a hover preview when a touch leaves after tapping a movement button', () => {
        const preview = vi.fn();
        const command = vi.fn();
        render(<MovementPad layout="menu" onPreviewDirection={preview} onCommand={command}/>);
        const north = screen.getByRole('button', {name: /North/i});
        const out = (pointerType: string) => {
            const event = new MouseEvent('pointerout', {bubbles: true, relatedTarget: document.body});
            Object.defineProperty(event, 'pointerType', {value: pointerType});
            fireEvent(north, event);
        };
        act(() => north.click());
        act(() => out('touch'));
        expect(command).toHaveBeenCalledTimes(1);
        expect(preview).not.toHaveBeenCalled();
        act(() => out('mouse'));
        expect(preview).toHaveBeenCalledExactlyOnceWith(null);
    });
    it('accepts the next tap when a held direction releases over its command menu', () => {
        const command = vi.fn();
        const hold = vi.fn();
        const release = vi.fn();
        render(<MovementPad layout="menu" onCommand={command} onDirectionHold={hold} onDirectionRelease={release}/>);
        const north = screen.getByRole('button', {name: /North/i});
        const pointer = (target: Element | Document | Window, type: string) => {
            const event = new MouseEvent(type, {bubbles: true, button: 0});
            Object.defineProperties(event, {pointerType: {value: 'touch'}, pointerId: {value: 1}});
            fireEvent(target, event);
        };
        pointer(north, 'pointerdown');
        act(() => vi.advanceTimersByTime(120));
        pointer(document.body, 'pointerup');
        expect(hold).toHaveBeenCalledWith('n');
        expect(release).toHaveBeenCalledWith('n');
        pointer(north, 'pointerdown');
        pointer(north, 'pointerup');
        fireEvent.click(north);
        expect(command).toHaveBeenCalledOnce();
        expect(command).toHaveBeenCalledWith('n', expect.anything());
    });
    it('suppresses the click generated by releasing a hold on the direction', () => {
        const command = vi.fn();
        render(<MovementPad layout="menu" onCommand={command} onDirectionHold={vi.fn()} onDirectionRelease={vi.fn()}/>);
        const north = screen.getByRole('button', {name: /North/i});
        const pointer = (type: string) => {
            const event = new MouseEvent(type, {bubbles: true, button: 0});
            Object.defineProperties(event, {pointerType: {value: 'touch'}, pointerId: {value: 1}});
            fireEvent(north, event);
        };
        pointer('pointerdown');
        act(() => vi.advanceTimersByTime(120));
        pointer('pointerup');
        fireEvent.click(north);
        expect(command).not.toHaveBeenCalled();
    });
    it('flashes Follow on click and clears the feedback', () => {
        const follow = vi.fn();
        render(<MovementPad layout="menu" onFollowClick={follow}/>);
        const button = screen.getByRole('button', {name:/Follow a room entity/i});
        fireEvent.click(button);
        expect(follow).toHaveBeenCalledOnce();
        expect(button.classList.contains('is-key-pressed')).toBe(true);
        act(() => vi.advanceTimersByTime(150));
        expect(button.classList.contains('is-key-pressed')).toBe(false);
    });
    it('colors the selected target token in swipe command previews', () => {
        useUIStore.setState({
            selectedTarget: {
                id: 'roomchars:1',
                displayName: 'lithe orc',
                keyword: 'orc',
                context: 'orc',
                category: 'cat-npc-enemy',
                setId: 'inline-cat-npc',
                accentColor: 'rgb(255, 85, 85)',
            },
        });
        const { container } = render(
            <MovementPad
                layout="menu"
                onGridSwipe={vi.fn()}
                resolveGridSwipe={() => 'follow orc'}
            />
        );
        const north = screen.getByRole('button', { name: /North/i });
        const pointer = (type: string, x: number, y: number) => {
            const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
            Object.defineProperties(event, { pointerType: { value: 'touch' }, pointerId: { value: 1 } });
            fireEvent(north, event);
        };
        pointer('pointerdown', 100, 100);
        pointer('pointermove', 100, 60);
        const target = container.querySelector<HTMLElement>('.movement-pad-preview-target');
        expect(target?.textContent).toBe('orc');
        expect(target?.style.color).toBe('rgb(255, 85, 85)');
        useUIStore.setState({ selectedTarget: null });
    });
});
