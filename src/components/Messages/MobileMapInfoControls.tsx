/** @file MobileMapInfoControls.tsx - Compact weather and exits actions below the mobile minimap. */
import React, { useEffect, useRef, useState } from 'react';
import { useMessageLogRender } from '../../context/GameContext';
import './MobileMapInfoControls.css';

// --- Map information actions ---
export const MobileMapInfoControls = ({ execute, haptic }: { execute: (command: string) => void; haptic?: (duration: number) => void }) => {
    const { gameState } = useMessageLogRender();
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const dismiss = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [open]);
    if (gameState !== 'playing') return null;
    const run = (command: string) => { haptic?.(12); execute(command); setOpen(false); };
    return <div className="mobile-map-info-controls" ref={root} role="group" aria-label="Map information">
        <button type="button" aria-expanded={open} aria-controls="mobile-map-weather-menu"
            onClick={() => { haptic?.(10); setOpen(value => !value); }}>Weather</button>
        <button type="button" onClick={() => run('exits')}>Exits</button>
        {open && <div id="mobile-map-weather-menu" className="mobile-map-weather-menu" role="group" aria-label="Weather reports">
            {(['local', 'global', 'fog'] as const).map(scope => <button type="button" key={scope}
                onClick={() => run(`weather ${scope}`)}>{scope}</button>)}
        </div>}
    </div>;
};
