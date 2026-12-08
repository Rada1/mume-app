/** @file DesktopGearControls.tsx — Desktop gear previews and mobile Obsidian gear panels. */
import React from 'react';
import { Pin } from 'lucide-react';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useDesktopGearPin } from '../../hooks/useDesktopGearPin';
import { CommandTreeGearQuickMenu } from './CommandTreeGearQuickMenu';
import { ObsidianMobileCharacterPanel } from './ObsidianMobileCharacterPanel';

// --- Gear controls ---
export function DesktopGearControls({ active, pin, controller, tree, open, close, compact = false }: {
    active: 'Equipment' | 'Inventory' | null;
    pin: ReturnType<typeof useDesktopGearPin>;
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    open: (kind: 'Equipment' | 'Inventory') => void;
    close: () => void;
    compact?: boolean;
}) {
    const navRef = React.useRef<HTMLElement>(null);
    const [maxWidth, setMaxWidth] = React.useState<number | null>(null);

    React.useLayoutEffect(() => {
        if (compact || !active) return;
        const button = navRef.current?.querySelector('button[aria-expanded="true"]');
        if (!button) return;
        const updateWidth = () => setMaxWidth(Math.max(0, button.getBoundingClientRect().right - 8));
        const onScroll = (event: Event) => {
            if (!(event.target instanceof Element) || event.target.contains(button)) updateWidth();
        };
        updateWidth();
        window.addEventListener('resize', updateWidth);
        window.addEventListener('scroll', onScroll, true);
        return () => {
            window.removeEventListener('resize', updateWidth);
            window.removeEventListener('scroll', onScroll, true);
        };
    }, [active, compact]);

    return <nav ref={navRef} className="command-tree-gear-controls" aria-label="Equipment and inventory">
        {(['Equipment', 'Inventory'] as const).map(label => <div key={label} className="command-tree-quick-gear"
            onPointerEnter={event => {
                if (compact || event.pointerType === 'touch' || (pin.pinned && active !== label)) return;
                open(label);
            }}
            onPointerLeave={event => { if (!compact && event.pointerType !== 'touch' && active === label && !pin.pinned) close(); }}
            onBlur={event => { if (!compact && !pin.pinned && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) close(); }}>
            <button type="button" aria-haspopup={compact ? 'dialog' : true} aria-expanded={active === label} aria-label={label} title={label}
                onFocus={event => {
                    if (!compact && event.currentTarget.matches(':focus-visible') && (!pin.pinned || active === label)) open(label);
                }}
                onClick={() => {
                    if (active === label && (compact || pin.pinned)) close();
                    else { open(label); if (!compact) pin.pin(); }
                }}><span className="desktop-control-label">{compact ? (label === 'Equipment' ? 'Eq' : 'Inv') : label}</span></button>
            {!compact && active === label && <CommandTreeGearQuickMenu kind={label} controller={controller} tree={tree}
                style={{ position: 'absolute', bottom: 'calc(100% + 4px)', right: 0, maxWidth: maxWidth ?? 'calc(100vw - 16px)' }}
                pinControl={<div className="command-tree-gear-pin-header"><span>{label}</span>
                    <button type="button" className="command-tree-gear-pin" aria-label={`${pin.pinned ? 'Unpin' : 'Pin'} ${label.toLowerCase()} panel`}
                        aria-pressed={pin.pinned} title={pin.pinned ? 'Unpin panel' : 'Pin panel open'} onClick={pin.togglePin}><Pin size={13} /></button>
                </div>} />}
        </div>)}
        {compact && active && <ObsidianMobileCharacterPanel title={active} onClose={close}>
            <CommandTreeGearQuickMenu key={active} kind={active} controller={controller} tree={tree} mobileReadabilitySplit />
        </ObsidianMobileCharacterPanel>}
    </nav>;
}
