/** @file useHeldPanelSecondTouch.test.tsx - Scroll shop stock with a second held-panel touch. */
// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useHeldPanelSecondTouch } from './useHeldPanelSecondTouch';

afterEach(() => { cleanup(); document.body.replaceChildren(); });

it.each(['mobile-terminal-shop-picker', 'mobile-practice-report'])('scrolls %s with the second finger without selecting the row', panelClass => {
    const hold = document.createElement('button');
    hold.dataset.activeMovementHold = 'true';
    const panel = document.createElement('section');
    panel.className = panelClass;
    const list = document.createElement('div');
    list.style.overflowY = 'auto';
    Object.defineProperty(list, 'scrollHeight', {value: 900});
    Object.defineProperty(list, 'clientHeight', {value: 200});
    const row = document.createElement('button');
    const click = vi.fn(); row.addEventListener('click', click);
    list.append(row); panel.append(list); document.body.append(hold, panel);
    renderHook(() => useHeldPanelSecondTouch(true));
    const pointer = (type: string, y: number) => {
        const event = new MouseEvent(type, {bubbles:true, cancelable:true, clientY:y});
        Object.defineProperties(event, {pointerType:{value:'touch'}, isPrimary:{value:false}, pointerId:{value:2}});
        row.dispatchEvent(event);
    };
    pointer('pointerdown', 150);
    pointer('pointermove', 120);
    pointer('pointermove', 80);
    pointer('pointerup', 80);
    expect(list.scrollTop).toBe(70);
    expect(click).not.toHaveBeenCalled();
    pointer('pointerdown', 100);
    pointer('pointerup', 100);
    expect(click).toHaveBeenCalledOnce();
});
