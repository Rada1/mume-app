/** @file MobileUtilityPopover.tsx - Anchored floating workspace for people and chat. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './MobileUtilityPopover.css';

// --- Floating workspace ---
export const MobileUtilityPopover = ({ panel, onClose, children }: {
    panel: 'people' | 'chat' | null; onClose: () => void; children: React.ReactNode;
}) => {
    const surface = useRef<HTMLDivElement>(null);
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    useLayoutEffect(() => { setAnchor(panel ? document.getElementById(`mobile-${panel}-trigger`) : null); }, [panel]);
    useEffect(() => {
        if (!panel) return;
        const dismiss = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (surface.current?.contains(target) || anchor?.contains(target)) return;
            if (panel === 'chat' && target instanceof Element && target.closest('#mud-input, .docked-input-form')) return;
            if (panel === 'chat' && document.activeElement instanceof HTMLElement && document.activeElement.id === 'mud-input') {
                document.activeElement.blur();
            }
            onClose();
        };
        document.addEventListener('pointerdown', dismiss, true);
        return () => document.removeEventListener('pointerdown', dismiss, true);
    }, [panel, anchor, onClose]);
    if (!panel) return <>{children}</>;
    if (!anchor) return null;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(420, window.innerWidth - 16);
    const left = Math.max(8, Math.min(panel !== 'chat' ? rect.left : rect.right - width, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom - 12;
    const showAbove = panel === 'chat';
    const style = !showAbove ? { left, top: rect.bottom + 4, width, maxHeight: Math.max(100, below) }
        : { left, bottom: window.innerHeight - rect.top + 4, width, maxHeight: Math.max(100, rect.top - 12) };
    return createPortal(<div ref={surface} className={`mobile-terminal-utility-popover${panel === 'chat' ? ' is-chat' : ''}`} style={style} onPointerDown={event => event.stopPropagation()}>{children}</div>, document.body);
};
