/** @file useInspectionAnchor.ts - Attach a top-layer inspection to the selected roster name. */
import { useLayoutEffect, useRef } from 'react';
import { useMobileTargetWorkspaceSurface } from './useMobileTargetWorkspaceSurface';

// --- Logic Section: Follow the selected row through reflow and scrolling ---
export function useInspectionAnchor() {
    const ref = useRef<HTMLElement>(null);
    useMobileTargetWorkspaceSurface(ref, true);
    useLayoutEffect(() => {
        const panel = ref.current;
        const scene = panel?.closest('.mume-two-shell')?.querySelector('.mume-two-scene');
        const target = scene?.querySelector<HTMLElement>('.mume-two-room-roster button[aria-expanded="true"], .mume-two-player > button[aria-expanded="true"]');
        if (!panel || !target || !scene) return;
        target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        const self = Boolean(target.closest('.mume-two-player'));
        panel.toggleAttribute('data-self', self);
        const position = () => {
            const rect = target.getBoundingClientRect();
            const room = scene.getBoundingClientRect();
            const available = self ? window.innerWidth - rect.right : rect.left;
            const side = available > 210 && window.innerWidth > 800;
            const width = Math.min(390, side ? available - 26 : window.innerWidth - 24);
            const center = rect.top + Math.min(16, rect.height / 2);
            const top = Math.max(10, Math.min(center - 52, window.innerHeight - panel.offsetHeight - 12));
            panel.style.width = width + 'px';
            panel.style.left = (side ? (self ? rect.right + 15 : rect.left - width - 15) : (window.innerWidth - width) / 2) + 'px';
            const above = rect.top > window.innerHeight - rect.bottom;
            const space = above ? rect.top : window.innerHeight - rect.bottom;
            panel.style.setProperty('--inspection-height', side ? '68dvh' : Math.max(80, space - 30) + 'px');
            panel.style.top = (side ? top : above ? rect.top - panel.offsetHeight - 12 : rect.bottom + 12) + 'px';
            panel.style.setProperty('--tip-x', rect.left + rect.width / 2 - panel.getBoundingClientRect().left + 'px');
            panel.dataset.placement = side ? 'side' : above ? 'above' : 'below';
            panel.style.setProperty('--tip', (center - top) + 'px');
            panel.toggleAttribute('data-linked', side && center >= room.top && center <= room.bottom);
        };
        position();
        const resize = new ResizeObserver(position);
        resize.observe(panel);
        resize.observe(scene);
        for (const node of scene.querySelectorAll('.mume-two-room-roster button, .mume-two-scene > *')) resize.observe(node);
        const changes = new MutationObserver(position);
        changes.observe(scene, { childList: true, subtree: true, characterData: true });
        window.addEventListener('scroll', position, true);
        window.addEventListener('resize', position);
        return () => {
            resize.disconnect();
            changes.disconnect();
            window.removeEventListener('scroll', position, true);
            window.removeEventListener('resize', position);
        };
    }, []);
    return ref;
}
