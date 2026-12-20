/** @file useHaptics.ts - Immediate input feedback without delayed pulses. */
import { useLayoutEffect, useRef } from 'react';
import type { MouseEvent, RefObject } from 'react';

// --- Browser feedback ---
let lastInput = -Infinity;
let lastCombat = -Infinity;
const triggerHaptic = (ms: number) => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    const duration = ms <= 15 ? 12 : ms <= 25 ? ms : Math.min(70, Math.max(35, ms));
    try {
        const accepted = navigator.vibrate(duration);
        if (accepted) lastInput = performance.now();
        return accepted;
    } catch {
        return false;
    }
};

const feedback = { triggerHaptic };
export const useHaptics = () => feedback;

// --- Keep incoming combat messages from interrupting rapid presses ---
export function pulseCombat() {
    const now = performance.now();
    if (now - lastInput < 100 || now - lastCombat < 150) return;
    try {
        if (navigator.vibrate?.(15)) lastCombat = now;
    } catch {
        // Vibration may be blocked by browser policy.
    }
}

// --- Movement button feedback ---
const acknowledgedClicks = new WeakSet<Event>();
export const hasMovementFeedback = (event: Event) => acknowledgedClicks.has(event);

export function useMovementFeedback(padRef: RefObject<HTMLDivElement | null>, pulse?: (ms: number) => unknown) {
    const released = useRef(new WeakMap<HTMLButtonElement, number>());
    useLayoutEffect(() => {
        const pad = padRef.current;
        if (!pad || !pulse) return;
        const touches = new Map<number, HTMLButtonElement>();
        const down = (event: PointerEvent) => {
            if (event.pointerType !== 'touch' || event.button !== 0 || !(event.target instanceof Element)) return;
            const button = event.target.closest<HTMLButtonElement>('button.movement-pad-cell, button.movement-pad-door-action');
            if (!button || button.disabled || button.dataset.mapGesture === 'true') return;
            released.current.delete(button);
            // A rejected vibration (e.g. before first activation) can retry at click.
            if (pulse(15) !== false) touches.set(event.pointerId, button);
        };
        const end = (event: PointerEvent) => {
            const button = touches.get(event.pointerId);
            touches.delete(event.pointerId);
            if (button && event.type === 'pointerup') released.current.set(button, event.pointerId);
        };
        // Native capture runs before React's bubbling hold and command handlers.
        pad.addEventListener('pointerdown', down, { capture: true, passive: true });
        window.addEventListener('pointerup', end, true);
        window.addEventListener('pointercancel', end, true);
        return () => {
            pad.removeEventListener('pointerdown', down, true);
            window.removeEventListener('pointerup', end, true);
            window.removeEventListener('pointercancel', end, true);
        };
    }, [padRef, pulse]);

    const onActivate = (event?: MouseEvent<HTMLButtonElement>) => {
        if (!event) { pulse?.(15); return; }
        const id = released.current.get(event.currentTarget);
        released.current.delete(event.currentTarget);
        const native = event.nativeEvent;
        const matched = id !== undefined && event.detail > 0 &&
            (!('pointerId' in native) || native.pointerId === id);
        if (!matched) pulse?.(15);
        acknowledgedClicks.add(native);
    };
    return { onActivate };
}
