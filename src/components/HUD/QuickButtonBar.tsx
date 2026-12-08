import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { useUIStore } from '../../stores/useUIStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useGame } from '../../context/GameContext';
import { doesCommandMatchQuickButton } from '../../utils/commandFeedbackUtils';
import { useQuickButtonDockAnchor } from '../../hooks/useQuickButtonDockAnchor';
import './QuickButtonBar.css';

const SWIPE_THRESHOLD = 40;

interface QuickChipProps {
    id: string;
    label: string;
    command: string;
    hotkey?: string;
    isPressed?: boolean;
    onFire: () => void;
    onRemove: () => void;
}

const QuickChip: React.FC<QuickChipProps> = ({ label, command, hotkey, isPressed, onFire, onRemove }) => {
    const [offsetX, setOffsetX] = useState(0);
    const [isDismissing, setIsDismissing] = useState(false);
    const pointerStartX = useRef<number | null>(null);
    const didSwipe = useRef(false);

    const handlePointerDown = (e: React.PointerEvent) => {
        // Keep the command input focused so tapping a quick button does not
        // dismiss the mobile keyboard before its command is sent.
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerStartX.current = e.clientX;
        didSwipe.current = false;
        setOffsetX(0);
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (pointerStartX.current === null) return;
        const dx = e.clientX - pointerStartX.current;
        if (Math.abs(dx) > 8) {
            didSwipe.current = true;
            setOffsetX(dx);
        }
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (pointerStartX.current === null) return;
        const dx = e.clientX - pointerStartX.current;
        pointerStartX.current = null;

        if (didSwipe.current && Math.abs(dx) >= SWIPE_THRESHOLD) {
            setIsDismissing(true);
            setTimeout(() => onRemove(), 220);
        } else {
            setOffsetX(0);
        }
    };

    const handleClick = () => {
        if (didSwipe.current) return;
        onFire();
    };

    const opacity = isDismissing ? 0 : Math.max(0, 1 - Math.abs(offsetX) / 120);
    const translateX = isDismissing
        ? (offsetX >= 0 ? 80 : -80)
        : offsetX;

    return (
        <button
            className={`quick-chip${isDismissing ? ' is-dismissing' : ''}${isPressed ? ' is-key-pressed' : ''}`}
            style={{
                transform: `translateX(${translateX}px)`,
                opacity,
                transition: isDismissing
                    ? 'transform 0.22s ease, opacity 0.22s ease'
                    : offsetX !== 0 ? 'none' : 'transform 0.12s ease',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={handleClick}
            title={hotkey ? `[${hotkey}] ${command}` : command}
        >
            {label}
        </button>
    );
};

export const QuickButtonBar: React.FC = () => {
    const isRetroMode = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
    const quickButtons = useUIStore(s => s.quickButtons);
    const addQuickButton = useUIStore(s => s.addQuickButton);
    const removeQuickButton = useUIStore(s => s.removeQuickButton);
    const { executeCommand, triggerHaptic, viewport } = useGame();
    const barRef = useQuickButtonDockAnchor(Boolean(viewport?.isMobile));

    const [isCreating, setIsCreating] = useState(false);
    const [labelInput, setLabelInput] = useState('');
    const [commandInput, setCommandInput] = useState('');
    const formRef = useRef<HTMLDivElement>(null);
    const commandInputRef = useRef<HTMLInputElement>(null);
    const restoreCommandFocusRef = useRef(false);

    const nextDefaultLabel = `Q${quickButtons.length + 1}`;

    const openCreate = useCallback(() => {
        triggerHaptic(10);
        restoreCommandFocusRef.current = Boolean(viewport?.isMobile);
        setLabelInput(`Q${quickButtons.length + 1}`);
        setCommandInput('');
        setIsCreating(true);
    }, [triggerHaptic, quickButtons.length, viewport?.isMobile]);

    const closeCreate = useCallback(() => {
        setIsCreating(false);
        setCommandInput('');
        setLabelInput('');
    }, []);

    const handleCreate = useCallback(() => {
        const cmd = commandInput.trim();
        if (!cmd) return;
        const lbl = labelInput.trim() || nextDefaultLabel;
        addQuickButton({ label: lbl, command: cmd });
        triggerHaptic(20);
        const shouldRestoreCommandFocus = restoreCommandFocusRef.current;
        restoreCommandFocusRef.current = false;
        closeCreate();
        if (shouldRestoreCommandFocus) {
            window.requestAnimationFrame(() => {
                document.getElementById('mud-input')?.focus();
            });
        }
    }, [commandInput, labelInput, nextDefaultLabel, addQuickButton, triggerHaptic, closeCreate]);

    const [pressedId, setPressedId] = useState<string | null>(null);
    const pressTimerRef = useRef<number | undefined>(undefined);

    const flashPressed = useCallback((id: string) => {
        window.clearTimeout(pressTimerRef.current);
        setPressedId(id);
        pressTimerRef.current = window.setTimeout(() => setPressedId(null), 140);
    }, []);

    const quickButtonsRef = useRef(quickButtons);
    useEffect(() => { quickButtonsRef.current = quickButtons; }, [quickButtons]);

    useEffect(() => {
        const onCommandExecuted = (event: Event) => {
            const cmd = (event as CustomEvent<{ cmd?: string }>).detail?.cmd;
            if (!cmd) return;
            const matched = quickButtonsRef.current.find(btn => doesCommandMatchQuickButton(cmd, btn.command));
            if (matched) {
                flashPressed(matched.id);
            }
        };

        window.addEventListener('mume:command-executed', onCommandExecuted);
        return () => {
            window.removeEventListener('mume:command-executed', onCommandExecuted);
            window.clearTimeout(pressTimerRef.current);
        };
    }, [flashPressed]);

    const handleFire = useCallback((command: string, id?: string) => {
        if (id) flashPressed(id);
        triggerHaptic(15);
        executeCommand(command, false, false, false, false, {
            shouldFocus: !viewport?.isMobile || viewport?.isKeyboardOpen
        });
    }, [triggerHaptic, executeCommand, flashPressed, viewport?.isKeyboardOpen, viewport?.isMobile]);

    // Global hotkey F1-F12 mapping
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const key = e.key;
            if (key.length === 2 && key[0] === 'F') {
                const fNum = parseInt(key.substring(1), 10);
                if (fNum >= 1 && fNum <= 12) {
                    const btnIndex = fNum - 1;
                    if (btnIndex < quickButtons.length) {
                        e.preventDefault();
                        e.stopPropagation();
                        const btn = quickButtons[btnIndex];
                        handleFire(btn.command, btn.id);
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [quickButtons, handleFire]);

    // Autofocus command input when form opens
    useEffect(() => {
        if (isCreating && commandInputRef.current) {
            commandInputRef.current.focus();
        }
    }, [isCreating]);

    // Close form on pointer outside
    useEffect(() => {
        if (!isCreating) return;
        const handleDown = (e: PointerEvent) => {
            if (formRef.current && !formRef.current.contains(e.target as Node)) {
                closeCreate();
            }
        };
        document.addEventListener('pointerdown', handleDown, { capture: true });
        return () => document.removeEventListener('pointerdown', handleDown, { capture: true });
    }, [isCreating, closeCreate]);

    if (isRetroMode) return null;

    return (
        <div ref={barRef} className="quick-button-bar">
            {isCreating && (
                <div className="quick-create-form" ref={formRef}>
                    <div style={{
                        fontSize: '0.55rem',
                        color: 'rgba(255, 255, 255, 0.4)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        padding: '1px 2px 3px 2px',
                        fontFamily: 'var(--font-mono, monospace)'
                    }}>
                        Hotkey: F{quickButtons.length + 1}
                    </div>
                    <input
                        className="quick-create-input quick-create-input--label"
                        type="text"
                        placeholder={nextDefaultLabel}
                        value={labelInput}
                        onChange={e => setLabelInput(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter') handleCreate();
                            if (e.key === 'Escape') closeCreate();
                        }}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                    <input
                        ref={commandInputRef}
                        className="quick-create-input"
                        type="text"
                        placeholder="command…"
                        value={commandInput}
                        onChange={e => setCommandInput(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter') handleCreate();
                            if (e.key === 'Escape') closeCreate();
                        }}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                    <button
                        className="quick-create-confirm"
                        onPointerDown={e => e.preventDefault()}
                        onClick={handleCreate}
                        disabled={!commandInput.trim()}
                    >
                        Create
                    </button>
                </div>
            )}
            <div className="quick-chip-row">
                {[...quickButtons].reverse().map(btn => {
                    const origIndex = quickButtons.findIndex(b => b.id === btn.id);
                    return (
                        <QuickChip
                            key={btn.id}
                            id={btn.id}
                            label={btn.label}
                            command={btn.command}
                            hotkey={origIndex !== -1 ? `F${origIndex + 1}` : undefined}
                            isPressed={pressedId === btn.id}
                            onFire={() => handleFire(btn.command, btn.id)}
                            onRemove={() => removeQuickButton(btn.id)}
                        />
                    );
                })}
                <button
                    className="quick-add-btn"
                    onClick={openCreate}
                    title="Add quick button"
                    aria-label="Add quick button"
                >
                    <Plus size={12} strokeWidth={2.5} />
                </button>
            </div>
        </div>
    );
};
