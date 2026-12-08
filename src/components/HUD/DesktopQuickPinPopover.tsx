/** @file DesktopQuickPinPopover.tsx — Upward DOS popover to create custom quick pins and manage existing pins. */
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { CustomButton, QuickButton } from '../../types';
import { getCommandTextColor } from '../../utils/swipeCommandColors';

// --- Logic Section ---
export interface QuickPinColorOption {
    id: string;
    label: string;
    hex: string;
}

export const QUICK_PIN_COLORS: QuickPinColorOption[] = [
    { id: 'wht', label: 'wht', hex: '#d4d4d4' },
    { id: 'grn', label: 'grn', hex: '#4ade80' },
    { id: 'amb', label: 'amb', hex: '#d4af37' },
    { id: 'blu', label: 'blu', hex: '#60a5fa' },
    { id: 'red', label: 'red', hex: '#f87171' },
];

export interface DesktopQuickPinPopoverProps {
    anchorRect: DOMRect;
    triggerRef: React.RefObject<HTMLButtonElement | null>;
    pinnedButtons: CustomButton[];
    quickButtons: QuickButton[];
    onAddQuick: (btn: { label: string; command: string; color?: string }) => void;
    onRemoveQuick: (id: string) => void;
    onUnpinCommand: (rawCommand: string) => void;
    onClose: () => void;
}

// --- Render Section ---
export const DesktopQuickPinPopover: React.FC<DesktopQuickPinPopoverProps> = ({
    anchorRect,
    triggerRef,
    pinnedButtons,
    quickButtons,
    onAddQuick,
    onRemoveQuick,
    onUnpinCommand,
    onClose,
}) => {
    const [label, setLabel] = useState('');
    const [command, setCommand] = useState('');
    const [color, setColor] = useState<string>('#d4d4d4');
    const popoverRef = useRef<HTMLDivElement>(null);
    const labelInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
        if (!isMobile) labelInputRef.current?.focus();
    }, []);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
            }
        };
        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (!target) return;
            if (popoverRef.current?.contains(target)) return;
            if (triggerRef.current?.contains(target)) return;
            onClose();
        };
        document.addEventListener('keydown', handleKeyDown, { capture: true });
        document.addEventListener('pointerdown', handlePointerDown, { capture: true });
        return () => {
            document.removeEventListener('keydown', handleKeyDown, { capture: true });
            document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
        };
    }, [onClose, triggerRef]);

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        const trimmedCmd = command.trim();
        if (!trimmedCmd) return;
        const trimmedLabel = label.trim() || trimmedCmd.split(/\s+/)[0];
        onAddQuick({
            label: trimmedLabel,
            command: trimmedCmd,
            color: color === '#d4d4d4' ? undefined : color,
        });
        setLabel('');
        setCommand('');
        setColor('#d4d4d4');
    };

    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 768;
    const rightOffset = Math.max(8, Math.min(viewportWidth - 320, viewportWidth - anchorRect.right));
    const bottomOffset = Math.max(8, viewportHeight - anchorRect.top + 8);
    const portalHost = (typeof document !== 'undefined' && document.querySelector('.app-container')) || document.body;
    const nextHotkey = quickButtons.length < 12 ? `F${quickButtons.length + 1}` : null;

    return createPortal(
        <div
            ref={popoverRef}
            className="retro-quick-pin-popover"
            role="dialog"
            aria-label="Quick pins"
            style={{ position: 'fixed', right: `${rightOffset}px`, bottom: `${bottomOffset}px` }}
        >
            <div className="retro-quick-pin-head">
                <span className="retro-quick-pin-title">┌─ QUICK PINS ─┐</span>
                {nextHotkey && <span className="retro-quick-pin-hotkey">next: {nextHotkey}</span>}
                <button type="button" className="retro-quick-pin-close" onClick={onClose} aria-label="Close quick pins">
                    [×]
                </button>
            </div>

            <form className="retro-quick-pin-form" onSubmit={handleSubmit}>
                <label className="retro-quick-pin-field">
                    <span>Label</span>
                    <input
                        ref={labelInputRef}
                        type="text"
                        value={label}
                        onChange={e => setLabel(e.target.value)}
                        placeholder="Heal"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                </label>
                <label className="retro-quick-pin-field">
                    <span>Cmd</span>
                    <input
                        type="text"
                        value={command}
                        onChange={e => setCommand(e.target.value)}
                        placeholder="cast 'cure light'"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                </label>
                <div className="retro-quick-pin-colors" role="radiogroup" aria-label="Pin color">
                    <span className="retro-quick-pin-colors-label">Color</span>
                    {QUICK_PIN_COLORS.map(opt => (
                        <button
                            key={opt.id}
                            type="button"
                            className={`retro-quick-pin-color${color === opt.hex ? ' is-selected' : ''}`}
                            style={{ color: opt.hex }}
                            aria-pressed={color === opt.hex}
                            onClick={() => setColor(opt.hex)}
                        >
                            [{opt.label}]
                        </button>
                    ))}
                </div>
                <div className="retro-quick-pin-actions">
                    <button type="submit" className="retro-quick-pin-submit" disabled={!command.trim()}>
                        [Add Pin]
                    </button>
                </div>
            </form>

            {(pinnedButtons.length > 0 || quickButtons.length > 0) && (
                <div className="retro-quick-pin-list" aria-label="Manage pins">
                    {pinnedButtons.map(button => {
                        const btnColor = getCommandTextColor(button.command, button.setId);
                        const btnLabel = button.label.replace(/%n/g, '').trim();
                        return (
                            <div key={`pin-${button.command}`} className="retro-quick-pin-item">
                                <span className="retro-quick-pin-item-label" style={btnColor ? { color: btnColor } : undefined}>
                                    [{btnLabel}]
                                </span>
                                <span className="retro-quick-pin-item-cmd">{button.command}</span>
                                <button
                                    type="button"
                                    className="retro-quick-pin-item-del"
                                    title={`Unpin ${btnLabel}`}
                                    aria-label={`Unpin ${btnLabel}`}
                                    onClick={() => onUnpinCommand(button.command)}
                                >
                                    [×]
                                </button>
                            </div>
                        );
                    })}
                    {quickButtons.map((qb, index) => (
                        <div key={qb.id} className="retro-quick-pin-item">
                            <span className="retro-quick-pin-item-label" style={qb.color ? { color: qb.color } : undefined}>
                                [{qb.label}]
                            </span>
                            <span className="retro-quick-pin-item-cmd">
                                {qb.command}
                                {index < 12 ? ` (F${index + 1})` : ''}
                            </span>
                            <button
                                type="button"
                                className="retro-quick-pin-item-del"
                                title={`Remove ${qb.label}`}
                                aria-label={`Remove ${qb.label}`}
                                onClick={() => onRemoveQuick(qb.id)}
                            >
                                [×]
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>,
        portalHost
    );
};
