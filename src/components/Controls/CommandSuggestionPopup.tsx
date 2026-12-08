/**
 * @file CommandSuggestionPopup.tsx
 * @description Portal popup component displaying selectable command, spell, and target suggestions.
 */

// --- Logic Section ---
import React, { FC, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Crosshair, Star, X } from 'lucide-react';
import { MumeCommandEntry } from '../../utils/mumeCommandCatalog';
import { CommandRecoverySuggestion } from '../../utils/commandRecoverySuggestions';
import { SpellSuggestion } from '../../utils/spellSuggestionUtils';
import { CommandTargetSuggestion } from '../../utils/commandSuggestionUtils';
import { formatMagicKeyRemaining } from '../../utils/magicKeyUtils';
import { getTargetItemTierClassName } from '../../utils/itemTier';
import { formatNumberedTargetLabel } from '../../utils/numberedTargetLabel';
import { stripShopProductQuantity } from '../../utils/shopVariantParser';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useCommandSuggestionAppearance } from '../../hooks/useCommandSuggestionAppearance';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { getRetroCommandType } from '../../utils/retroCommandLabels';
import { CommandTargetRail } from './CommandTargetRail';
import './CommandSuggestionPopup.css';
import './CommandTargetRail.css';
import './AliasSuggestions.css';

export interface CommandSuggestionPopupProps {
    show: boolean;
    style: React.CSSProperties;
    showSpellPopup: boolean;
    showTargetPopup: boolean;
    showRecoveryPopup?: boolean;
    recoverySuggestions?: CommandRecoverySuggestion[];
    recoveryInput?: string | null;
    recoveryExplanation?: string;
    spellSuggestions: SpellSuggestion[];
    targetSuggestions: CommandTargetSuggestion[];
    selectedTargetKey?: string | null;
    commandSuggestions: MumeCommandEntry[];
    selectedCommandFull?: string | null;
    suggestionSelectionIndex?: number | null;
    targetRail?: boolean;
    activeInput?: string;
    railSpells?: SpellSuggestion[];
    onChooseRailCommand?: (entry: MumeCommandEntry) => void;
    placement?: 'top' | 'bottom';
    onChooseSpell: (spell: string, send?: boolean) => void;
    onChooseTarget: (target: string, send?: boolean) => void;
    onToggleMagicKeyFavorite: (key: string) => void;
    onClearMagicKey: (key: string) => void;
    onChooseCommand: (entry: MumeCommandEntry, send?: boolean) => void;
    onChooseRecovery?: (entry: CommandRecoverySuggestion, send?: boolean) => void;
}

const SendSuggestion = ({ label, onSend }: { label: string; onSend: () => void }) => (
    <button type="button" className="command-suggestion-send" aria-label={`Send ${label}`}
        onPointerDown={event => event.preventDefault()} onClick={event => { event.stopPropagation(); onSend(); }}>send</button>
);

export const CommandSuggestionPopup: FC<CommandSuggestionPopupProps> = ({
    show,
    style,
    placement = 'bottom',
    showSpellPopup,
    showTargetPopup,
    showRecoveryPopup = false,
    recoverySuggestions = [],
    recoveryInput,
    recoveryExplanation,
    spellSuggestions,
    targetSuggestions,
    selectedTargetKey,
    commandSuggestions,
    selectedCommandFull,
    suggestionSelectionIndex = null,
    targetRail = false,
    activeInput = '',
    railSpells = [],
    onChooseRailCommand,
    onChooseSpell,
    onChooseTarget,
    onToggleMagicKeyFavorite,
    onClearMagicKey,
    onChooseCommand,
    onChooseRecovery
}) => {
    const isImmersionMode = useSettingsStore(state => state.isImmersionMode);
    const isClassicMode = useSettingsStore(state => state.isClassicMode);
    const isRetroMode = useSettingsStore(state => state.isRetroMode);
    const theme = useSettingsStore(state => state.theme);
    const commandColor = (command: string) => {
        const color = getCommandTextColor(command);
        if (theme !== 'light') return color;
        if (color === '#ffd700') return '#775700';
        if (color === '#f8fafc') return '#2f2a20';
        if (color === '#f97316') return '#9a4800';
        return color;
    };
    const targetAppearance = useCommandSuggestionAppearance();
    const popupRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (show && suggestionSelectionIndex !== null) {
            popupRef.current?.querySelector<HTMLElement>('.command-suggestion-option.is-selected')?.scrollIntoView({ block: 'nearest' });
        }
    }, [show, suggestionSelectionIndex]);
    const [now, setNow] = useState(Date.now());
    const hasExpiringPortkeys = show && targetSuggestions.some(entry => entry.meta === 'magic-key' && entry.expiresAt !== undefined);

    useEffect(() => {
        if (!hasExpiringPortkeys) return;
        const interval = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(interval);
    }, [hasExpiringPortkeys]);

    const previousCommands = useRef<MumeCommandEntry[]>([]);
    useEffect(() => {
        if (!show) previousCommands.current = [];
        else if (!showTargetPopup && !showSpellPopup && !showRecoveryPopup && commandSuggestions.length > 1) {
            previousCommands.current = commandSuggestions;
        }
    }, [commandSuggestions, show, showRecoveryPopup, showSpellPopup, showTargetPopup]);
    const splitTargets = targetRail && Boolean(activeInput.trim()) && showTargetPopup && !showSpellPopup && !showRecoveryPopup && !targetSuggestions.some(entry => entry.meta === 'magic-key');
    const railCommands = previousCommands.current.some(entry => entry.full === selectedCommandFull)
        ? previousCommands.current : commandSuggestions;

    if (!show || isClassicMode) return null;

    const popupKind = showTargetPopup
        ? (targetSuggestions.some(entry => entry.meta === 'magic-key') ? 'portkeys' : 'targets')
        : showRecoveryPopup ? 'recovery'
        : showSpellPopup ? 'spells' : 'commands';

    return ReactDOM.createPortal(
        <div
            ref={popupRef}
            className={`command-suggestion-popup placement-${placement}${isImmersionMode ? ' immersion-glass' : ''}${splitTargets ? ' has-command-rail' : ''}`}
            data-popup-kind={popupKind}
            role={splitTargets ? 'group' : 'listbox'}
            aria-label={showTargetPopup
                ? targetSuggestions.some(entry => entry.meta === 'magic-key') ? 'MUME portkey suggestions' : 'MUME target suggestions'
                : showRecoveryPopup ? 'Possible MUME commands'
                : showSpellPopup ? 'MUME spell suggestions' : 'MUME command suggestions'}
            style={style}
        >
            {splitTargets && <CommandTargetRail input={activeInput} selectedCommand={selectedCommandFull}
                commands={railCommands} spells={railSpells} commandColor={commandColor}
                onChooseCommand={onChooseRailCommand || onChooseCommand} onChooseSpell={onChooseSpell} />}
            {showRecoveryPopup
                ? <>
                    <div className="command-suggestion-heading">
                        {recoveryInput ? `Try instead of “${recoveryInput}”` : 'Possible commands'}
                    </div>
                    {recoveryExplanation && <div className="command-recovery-explanation" role="status">{recoveryExplanation}</div>}
                    {recoverySuggestions.map((entry, index) => (
                        <div className="command-suggestion-action-row" key={entry.key}>
                        <button
                            type="button"
                            className={`command-suggestion-option is-command-row is-recovery-row${index === (suggestionSelectionIndex ?? 0) ? ' is-selected' : ''}`}
                            style={{ '--suggestion-command-color': commandColor(entry.command) } as React.CSSProperties}
                            aria-label={isRetroMode ? undefined : `${entry.label}, command: ${entry.command}`}
                            onPointerDown={event => {
                                event.preventDefault();
                            }}
                            onClick={() => onChooseRecovery?.(entry)}
                        >
                            <span className="command-suggestion-name">{entry.label}</span>
                            <span className="command-suggestion-full">{isRetroMode ? entry.hint : entry.command}</span>
                        </button>
                        <SendSuggestion label={entry.label} onSend={() => onChooseRecovery?.(entry, true)} />
                        </div>
                    ))}
                </>
                : showSpellPopup
                ? spellSuggestions.map((entry, index) => {
                    return (
                        <div className="command-suggestion-action-row" key={entry.key}>
                        <button
                            type="button"
                            className={`command-suggestion-option target-suggestion-option is-command-row${index === (suggestionSelectionIndex ?? 0) ? ' is-selected' : ''}`}
                            style={{ '--suggestion-command-color': commandColor(`cast '${entry.value}'`) } as React.CSSProperties}
                            onPointerDown={event => {
                                event.preventDefault();
                            }}
                            onClick={event => { event.stopPropagation(); onChooseSpell(entry.value); }}
                        >
                            <span className="command-suggestion-name">
                                {isRetroMode ? <><span className="retro-cast-prefix">Cast </span>'{entry.label}'</> : entry.label}
                            </span>
                            <span className="command-suggestion-full">{isRetroMode ? getRetroCommandType(`cast '${entry.value}'`) : 'spell'}</span>
                        </button>
                        <SendSuggestion label={entry.label} onSend={() => onChooseSpell(entry.value, true)} />
                        </div>
                    );
                })
                : showTargetPopup
                ? <div className="command-target-lane" role={splitTargets ? 'listbox' : undefined}
                    aria-label={splitTargets ? 'MUME target suggestions' : undefined}>
                    {(splitTargets || popupKind === 'portkeys') && <div className="command-suggestion-heading">{popupKind === 'portkeys' ? 'Portkeys' : 'Targets'}</div>}
                    <div className="command-target-lane-list">
                {targetSuggestions.map((entry, index) => {
                    const isSelected = suggestionSelectionIndex === null ? selectedTargetKey === entry.key : suggestionSelectionIndex === index;
                    const isMagicKey = entry.meta === 'magic-key';
                    const isShopItem = entry.meta === 'shop-item';
                    const targetText = entry.meta === 'shop-category' || entry.meta === 'shop-filter' ? entry.label
                        : /^\d+\./.test(entry.value) ? formatNumberedTargetLabel(entry.label, entry.value) : entry.value;
                    const ariaLabel = isMagicKey || isShopItem
                        ? `${entry.label} ${entry.value}${entry.isCurrentTarget ? ' Current target' : isSelected ? ' Tab' : ''}`
                        : `${targetText}${entry.isCurrentTarget ? ' Current target' : ''}`;
                    const appearance = targetAppearance(entry);
                    const option = (
                        <button
                            type="button"
                            className={`command-suggestion-option target-suggestion-option is-target-row${isSelected ? ' is-selected' : ''}${entry.isCurrentTarget ? ' is-current-target' : ''}`}
                            role="option"
                            aria-selected={isSelected}
                            aria-label={ariaLabel}
                            data-target-kind={appearance.kind}
                            style={{ '--suggestion-target-color': appearance.color } as React.CSSProperties}
                            onPointerDown={event => {
                                event.preventDefault();
                            }}
                            onClick={event => { event.stopPropagation(); onChooseTarget(entry.value); }}
                        >
                            <span className={`command-suggestion-name ${getTargetItemTierClassName(entry.label)}`.trim()} title={isMagicKey ? entry.label : undefined}>
                                {isMagicKey ? entry.customLabel || entry.label : isShopItem ? stripShopProductQuantity(entry.label) : targetText}
                            </span>
                            {entry.isCurrentTarget && <span className="command-suggestion-current-target"><Crosshair size={12} strokeWidth={1.75} aria-hidden="true" /></span>}
                            {(isMagicKey || isShopItem) && <span className="command-suggestion-full">
                                {isMagicKey ? `key ${entry.value} · ${formatMagicKeyRemaining(entry.expiresAt, now)}` : `#${entry.value}${isSelected ? ' · Tab' : ''}`}
                            </span>}
                        </button>
                    );

                    return isMagicKey ? (
                        <div className="command-suggestion-portkey-row" key={entry.key}>
                            {option}
                            <SendSuggestion label={entry.customLabel || entry.label} onSend={() => onChooseTarget(entry.value, true)} />
                            <button
                                type="button"
                                className={`command-suggestion-portkey-favorite${entry.isFavorite ? ' is-favorite' : ''}`}
                                aria-label={`${entry.isFavorite ? 'Remove' : 'Add'} ${entry.customLabel || entry.label} ${entry.isFavorite ? 'from' : 'to'} favorites`}
                                aria-pressed={Boolean(entry.isFavorite)}
                                title={entry.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                                onPointerDown={event => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    onToggleMagicKeyFavorite(entry.value);
                                }}
                                onClick={event => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    if (event.detail === 0) onToggleMagicKeyFavorite(entry.value);
                                }}
                            ><Star size={12} fill={entry.isFavorite ? 'currentColor' : 'none'} aria-hidden="true" /></button>
                            <button
                                type="button"
                                className="command-suggestion-portkey-clear"
                                aria-label={`Delete portkey ${entry.customLabel || entry.label}`}
                                title="Delete saved portkey"
                                onPointerDown={event => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    onClearMagicKey(entry.value);
                                }}
                                onClick={event => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    if (event.detail === 0) onClearMagicKey(entry.value);
                                }}
                            ><X size={13} aria-hidden="true" /></button>
                        </div>
                    ) : <div className="command-suggestion-action-row" key={entry.key}>{option}
                        <SendSuggestion label={entry.label} onSend={() => onChooseTarget(entry.value, true)} />
                    </div>;
                })}
                    </div>
                </div>
                : commandSuggestions.map((entry, index) => {
                    const isSelected = suggestionSelectionIndex === null ? selectedCommandFull === entry.full : suggestionSelectionIndex === index;
                    const detail = isRetroMode
                        ? entry.aliasExpansion ? 'Alias' : getRetroCommandType(entry.full)
                        : entry.aliasExpansion ? `→ ${entry.aliasExpansion}` : isSelected ? 'selected' : entry.full;
                    return (
                        <div className="command-suggestion-action-row" key={entry.display}>
                        <button
                            type="button"
                            className={`command-suggestion-option is-command-row${isSelected ? ' is-selected' : ''}${entry.aliasExpansion ? ' is-alias' : ''}`}
                            style={{ '--suggestion-command-color': commandColor(entry.aliasExpansion || entry.full) } as React.CSSProperties}
                            onPointerDown={event => {
                                event.preventDefault();
                            }}
                            onClick={event => { event.stopPropagation(); onChooseCommand(entry); }}
                        >
                            <span className="command-suggestion-name">{entry.display}</span>
                            {detail && <span className="command-suggestion-full" title={isRetroMode ? undefined : entry.aliasExpansion}>
                                {detail}
                            </span>}
                        </button>
                        <SendSuggestion label={entry.display} onSend={() => onChooseCommand(entry, true)} />
                        </div>
                    );
                })}
        </div>,
        document.body
    );
};

export default CommandSuggestionPopup;
