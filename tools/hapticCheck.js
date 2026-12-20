/** @file Isolated phone test using the live movement feedback hook. */
import { createElement, useRef, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { useHaptics, useMovementFeedback } from '../src/hooks/interactions/useHaptics';

// --- Record actual browser calls only on this test page ---
const get = id => document.getElementById(id);
const native = navigator.vibrate?.bind(navigator);
const events = [];
const previous = new Map();
let inputs = 0, calls = 0, accepted = 0, start = 0;
let busy = false;
function render() {
    get('counts').textContent = native
        ? `${inputs} inputs · ${calls} requests · ${accepted} accepted`
        : 'This browser does not expose vibration.';
    get('log').textContent = events.slice(-24).reverse().join('\n');
}
function record(kind, label) {
    const now = performance.now();
    if (!events.length) start = now;
    const gap = previous.has(kind) ? Math.round(now - previous.get(kind)) + ' ms' : '—';
    previous.set(kind, now);
    events.push(`${String(Math.round(now - start)).padStart(5)} ms  ${gap.padStart(6)}  ${label}`);
    render();
}
if (native) navigator.vibrate = duration => {
    calls++;
    let ok = false;
    try { ok = native(duration); } catch { /* Report rejection below. */ }
    if (ok) accepted++;
    record('request', `${duration} ms ${ok ? 'accepted' : 'rejected'}`);
    return ok;
};
function clear() {
    events.length = inputs = calls = accepted = 0;
    previous.clear();
    render();
}
function input(label) {
    inputs++;
    record('input', label);
}

// --- Manual taps and repeatable bursts ---
function Pad() {
    const ref = useRef(null);
    const { triggerHaptic } = useHaptics();
    const pulse = ms => get('mode').value === 'App' ? triggerHaptic(ms) : navigator.vibrate(ms);
    const feedback = useMovementFeedback(ref, pulse);
    useLayoutEffect(() => { get('run').onclick = run; });
    return createElement('div', { ref }, createElement('button', {
        id: 'tap', className: 'movement-pad-cell', disabled: !native,
        onPointerDownCapture: () => input('tap'),
        onClick: event => {
            if (!event.detail) input('activation');
            feedback.onActivate(event);
        },
    }, 'Tap here'));
    async function run() {
        if (busy || !native) return;
        busy = true;
        const controls = document.querySelectorAll('button,select');
        controls.forEach(control => control.disabled = true);
        const gap = parseInt(get('gap').value, 10);
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        await wait(350);
        clear();
        for (let i = 1; i <= 6; i++) {
            input('pulse ' + i);
            if (get('mode').value === 'App') triggerHaptic(9);
            else navigator.vibrate(9);
            await wait(gap);
        }
        await wait(100);
        controls.forEach(control => control.disabled = false);
        busy = false;
    };
}
createRoot(get('pad')).render(createElement(Pad));
for (const id of ['mode', 'gap']) get(id).onchange = clear;
get('reset').onclick = clear;
clear();

