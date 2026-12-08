/** @file MobileFullscreenButton.tsx — Top-left fullscreen toggle for mobile browsers. */
import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

// --- Mobile fullscreen toggle ---
export const MobileFullscreenButton: React.FC = () => {
    const [active, setActive] = React.useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));
    const installedFullscreen = typeof window !== 'undefined' && !active && window.matchMedia('(display-mode: fullscreen)').matches;
    const supported = typeof document !== 'undefined'
        && Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen && document.exitFullscreen);

    React.useEffect(() => {
        if (!supported) return;
        const update = () => setActive(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', update);
        return () => document.removeEventListener('fullscreenchange', update);
    }, [supported]);

    if (!supported || installedFullscreen) return null;

    const toggle = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
        } catch {
            // Browser rejected fullscreen gesture; ignore silently.
        }
    };

    return (
        <button
            type="button"
            className="client-fullscreen-trigger"
            aria-label={active ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-pressed={active}
            title={active ? 'Exit fullscreen' : 'Enter fullscreen'}
            onClick={() => { void toggle(); }}
        >
            {active ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        </button>
    );
};
