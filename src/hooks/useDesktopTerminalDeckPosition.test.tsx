// @vitest-environment jsdom
/** @file useDesktopTerminalDeckPosition.test.tsx — Desktop layout work during log updates. */
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDesktopTerminalDeckPosition } from './useDesktopTerminalDeckPosition';

// --- Geometry and anchor lifecycle ---
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

it('skips anchor searches for log mutations and observes replacement controls', async () => {
    const observe = vi.fn();
    const unobserve = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
        observe = observe;
        unobserve = unobserve;
        disconnect = vi.fn();
    });
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    document.body.innerHTML = '<main class="desktop-center-column"></main><div id="retro-character-footer"></div><div class="desktop-top-right-toggles"></div>';
    const log = document.querySelector('main')!;
    const footer = document.getElementById('retro-character-footer')!;
    renderHook(() => useDesktopTerminalDeckPosition());
    const search = vi.spyOn(document, 'querySelector');
    for (let i = 0; i < 100; i++) {
        log.append(document.createElement('span'));
        await Promise.resolve();
    }
    expect(search).not.toHaveBeenCalledWith('#retro-character-footer');
    expect(search).not.toHaveBeenCalledWith('.desktop-top-right-toggles');
    const replacement = footer.cloneNode();
    footer.replaceWith(replacement);
    await Promise.resolve();
    expect(unobserve).toHaveBeenCalledWith(footer);
    expect(observe).toHaveBeenCalledWith(replacement);
});
