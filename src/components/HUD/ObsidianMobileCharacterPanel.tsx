/** @file ObsidianMobileCharacterPanel.tsx — Shared bottom surface for mobile Obsidian character views. */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './ObsidianMobileCharacterPanel.css';

// --- Panel placement and dismissal ---
export function ObsidianMobileCharacterPanel({ id, title, children, onClose }: {
    id?: string;
    title: string;
    children: ReactNode;
    onClose: () => void;
}) {
    const panel = useRef<HTMLDivElement>(null);
    const app = typeof document !== 'undefined' ? document.querySelector('.app-container') : null;

    useEffect(() => {
        if (!app) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target;
            if (!(target instanceof Element) || target.closest('.command-tree-you-header') || panel.current?.contains(target)) return;
            onClose();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [app, onClose]);

    return app && createPortal(
        <div ref={panel} id={id} className="obsidian-mobile-character-panel command-tree-v2" role="dialog" aria-label={title}>
            <header className="obsidian-mobile-character-panel-header">
                <span>{title}</span>
                <button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X size={15} aria-hidden="true" /></button>
            </header>
            {children}
        </div>,
        app
    );
}
