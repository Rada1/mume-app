/** @file MobileTerminalStrip.tsx — Dedicated 36px strip for custom quick commands, inline add, and tile bind controls. */
import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PopoverState } from '../../types';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import type { BindSlotKey } from './MobileTerminalBinder';
import { useUIStore } from '../../stores/useUIStore';
import { DesktopQuickPinPopover } from './DesktopQuickPinPopover';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useSecondaryTerminalFilterTouch } from '../../hooks/useSecondaryTerminalFilterTouch';

export const isMobileTerminalInlineEntity = (state: PopoverState | null | undefined): boolean => Boolean(
    state?.entityId
    && !state.commandPanelCapture
    && !state.sceneInlineTarget
    && !['command-panel-room', 'command-panel-self'].includes(state.entityId)
    && (!state.type || state.type === 'menu')
    && state.menuDisplay !== 'dial'
);

interface MobileTerminalStripProps {
    controller: ReturnType<typeof useCommandTreeController>;
    character: string;
    deckMode: 'suggested' | 'all';
    onChangeDeckMode: (mode: 'suggested' | 'all') => void;
    bindMode: boolean;
    editingTile: MobileTerminalTile | null;
    selectedSlot: BindSlotKey;
    onEnterBind: () => void;
    onExitBind: () => void;
    onBackToTiles: () => void;
    onClearSlot: () => void;
    onResetTile: () => void;
}

// --- Dedicated 36px Quick / Bind Strip ---
export const MobileTerminalStrip: React.FC<MobileTerminalStripProps> = ({
    controller,
    character,
    deckMode,
    onChangeDeckMode,
    bindMode,
    editingTile,
    onEnterBind,
    onExitBind,
    onBackToTiles,
    onClearSlot,
    onResetTile,
}) => {
    const [addingQuick, setAddingQuick] = useState(false);
    const [addAnchorRect, setAddAnchorRect] = useState<DOMRect | null>(null);
    const addBtnRef = useRef<HTMLButtonElement | null>(null);
    const secondaryTouch = useSecondaryTerminalFilterTouch();

    const quickCommands = useUIStore(state => state.quickButtons);
    const addQuickButton = useUIStore(state => state.addQuickButton);
    const removeQuickButton = useUIStore(state => state.removeQuickButton);

    const editBtn = (
        <button
            type="button"
            className="mobile-terminal-strip-tool mobile-terminal-edit-corner"
            aria-label="Edit tiles"
            onClick={onEnterBind}
            {...secondaryTouch}
        >
            edit
        </button>
    );

    // 1) Bind Mode Strip
    if (bindMode) {
        return (
            <div className="mobile-terminal-strip is-bind" role="toolbar" aria-label="Swipe and tap binding controls">
                <span className="mobile-terminal-strip-prefix">
                    EDIT
                </span>
                <div className="mobile-terminal-strip-scroll">
                    {editingTile ? (
                        <>
                            <button type="button" className="mobile-terminal-strip-tool" onClick={onBackToTiles}>← tiles</button>
                            <button type="button" className="mobile-terminal-strip-tool" onClick={onClearSlot}>clear</button>
                            <button type="button" className="mobile-terminal-strip-tool" onClick={onResetTile}>reset</button>
                        </>
                    ) : (
                        <span className="mobile-terminal-strip-hint">Choose a tile or edit a command</span>
                    )}
                </div>
                <div className="mobile-terminal-strip-tools">
                    <button type="button" className="mobile-terminal-strip-tool is-accent" onClick={onExitBind}>done</button>
                </div>
            </div>
        );
    }

    // 2) Default Resting State: Custom Quick Commands + [+] (DesktopQuickPinPopover) + [edit]
    const quickStrip = (
        <div className="mobile-terminal-strip" role="toolbar" aria-label="Quick commands and edit controls" {...secondaryTouch}>
            <div className="mobile-terminal-strip-scroll">
                {quickCommands.length > 0 ? quickCommands.map(item => (
                    <span key={item.id} className="mobile-terminal-quick-chip">
                        <button
                            type="button"
                            className="mobile-terminal-strip-btn"
                            style={{ color: getCommandTextColor(item.command) }}
                            onClick={() => {
                                controller.game.triggerHaptic(14);
                                executeCommandPanelInput(controller.game, item.command);
                            }}
                        >
                            {item.label}
                        </button>
                        <button
                            type="button"
                            className="mobile-terminal-quick-del"
                            aria-label={`Remove ${item.label}`}
                            onClick={() => removeQuickButton(item.id)}
                        >
                            ×
                        </button>
                    </span>
                )) : null}
            </div>
            <div className="mobile-terminal-strip-tools">
                <button
                    ref={addBtnRef}
                    type="button"
                    className="mobile-terminal-strip-tool"
                    aria-label="Add quick command"
                    onClick={() => {
                        if (addingQuick) {
                            setAddingQuick(false);
                            return;
                        }
                        if (addBtnRef.current) setAddAnchorRect(addBtnRef.current.getBoundingClientRect());
                        setAddingQuick(true);
                    }}
                >
                    +
                </button>
                {editBtn}
            </div>
        </div>
    );
    const pinPopover = addingQuick && addAnchorRect ? (
        <DesktopQuickPinPopover
            anchorRect={addAnchorRect}
            triggerRef={addBtnRef}
            pinnedButtons={[]}
            quickButtons={quickCommands}
            onAddQuick={btn => {
                addQuickButton(btn);
                controller.game.triggerHaptic(12);
            }}
            onRemoveQuick={removeQuickButton}
            onUnpinCommand={() => {}}
            onClose={() => setAddingQuick(false)}
        />
    ) : null;
    const logHost = typeof document !== 'undefined' ? document.querySelector('.message-log-container') : null;
    if (logHost) {
        return (
            <>
                {pinPopover}
                {createPortal(
                    <div className="mobile-terminal-strip is-log-floating" role="region" aria-label="Quick commands">
                        {quickStrip.props.children}
                    </div>,
                    logHost
                )}
            </>
        );
    }
    return <>{quickStrip}{pinPopover}</>;
};
