/** @file MobileTerminalDeck.tsx — Unified pure-text mobile retro terminal command grid (Suggested & All) with flipped typography and in-tile swipe morphing. */
import React from 'react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import type { TerminalSwipeFeedback, TerminalSwipeState } from '../../hooks/useMobileTerminalGestures';
import { getTerminalCommandShortLabel, type TerminalTileId } from '../../utils/mobileTerminalDeck';
import { formatSuggestedCmdSubtitle, type SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import { getTerminalAbilityGroup } from '../../utils/mobileTerminalVerbGroups';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { getPredictionCommandColor } from '../../utils/predictionCommandColor';
import { focusVisibleCommandInput } from '../../utils/focusVisibleCommandInput';
import { isMobileCommandTargetless } from '../../utils/mobileCommandTiles';
import { usePredictionTransitions } from '../../hooks/usePredictionTransitions';
import { isCommandTreeOffensiveTargetAction } from '../../utils/commandTreeCurrentTarget';
import { getMobileTileTargetToken } from '../../utils/mobileTileTargetToken';
import { getMobileTerminalPreviewParts } from '../../utils/mobileTerminalPreviewLabel';
import { useDesktopTargetWorkspaceStore } from '../../stores/useDesktopTargetWorkspaceStore';
import { useUIStore } from '../../stores/useUIStore';
import { getInlineCategoryAxes } from '../../utils/inlineCategoryAxes';
import { isCatalogInlineMenu } from '../../utils/popoverPanelUtils';
import { CatalogInlineActions } from '../Popovers/CatalogInlineActions';
import { useCommandDispatch } from '../../context/GameContext';
import { findSelectedTerminalTarget } from '../../utils/mobileTerminalPointedTarget';
import { MobileTerminalSwipeGrid, supportsDeckPreview } from './MobileTerminalSwipeGrid';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useTerminalTargetColor } from '../../hooks/useTerminalTargetColor';
import './MobileTerminalDeck.css';

type DeckTile = MobileTerminalTile | SuggestedTerminalTile;

interface MobileTerminalDeckGridProps {
    tiles: DeckTile[];
    suggestions?: SuggestedTerminalTile[];
    deckMode: 'suggested' | 'all';
    groupCount: number;
    pressingTileId: TerminalTileId | null;
    activeSwipe: TerminalSwipeState | null;
    swipeFeedback?: TerminalSwipeFeedback | null;
    bindMode?: boolean;
    abilitySyncStatus?: string;
    onPickBindTile?: (tile: DeckTile, index: number) => void;
    getSwipeCommand: (tile: MobileTerminalTile, dir: SwipeDirection) => CustomButton | null;
    getFoodQuickTarget: (button: CustomButton) => CommandActionTargetEntry | undefined;
    getValidTargetsForCommand: (tileId: TerminalTileId, button: CustomButton) => CommandActionTargetEntry[];
    handlers: (tile: DeckTile, options?: { scrollable?: boolean; deckGrid?: boolean; slimMode?: boolean }) => {
        onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
    };
}

// --- Pure-Text Terminal Grid (Suggested 2x2/2x3 or All 3x4) ---
export const MobileTerminalDeckGrid: React.FC<MobileTerminalDeckGridProps> = React.memo(({
    tiles,
    deckMode,
    groupCount,
    pressingTileId,
    activeSwipe,
    swipeFeedback,
    bindMode = false,
    abilitySyncStatus = 'ready',
    onPickBindTile,
    getValidTargetsForCommand,
    getSwipeCommand,
    handlers,
}) => {
    const selectedInline = useUIStore(state => state.selectedTarget);
    const { colorFor } = useTerminalTargetColor();
    const oneHanded = useSettingsStore(state => state.oneHandedMode);
    const mobileSlimMode = useSettingsStore(state => state.mobileSlimMode);
    const preview = !bindMode && activeSwipe?.previewGrid ? activeSwipe : null;
    const previewRef = React.useRef<HTMLDivElement>(null);
    React.useLayoutEffect(() => {
        const pane = previewRef.current;
        if (!pane || !oneHanded) return;
        const active = pane.querySelector<HTMLElement>('[data-swipe-hovered]');
        if (!active) return;
        const offset = active.getBoundingClientRect().top - pane.getBoundingClientRect().top;
        if (offset < 0) pane.scrollTop += offset;
        else if (offset + active.offsetHeight > pane.clientHeight) pane.scrollTop += offset + active.offsetHeight - pane.clientHeight;
    }, [preview?.direction, oneHanded]);
    const gridModeClass = deckMode === 'suggested'
        ? (tiles.length > 9 ? ' is-suggested is-suggested-12'
            : tiles.length > 6 ? ' is-suggested is-suggested-9'
            : tiles.length > 4 ? ' is-suggested is-suggested-6'
            : ' is-suggested is-suggested-4')
        : '';

    return (
        <section className="command-tree-branch terminal-inline-popover command-tree-main-branch mobile-terminal-grid-branch" aria-label="Mobile terminal command deck">
            {preview && <div className="terminal-swipe-preview" ref={previewRef} inert>
                <MobileTerminalSwipeGrid tile={preview.tile} oneHanded={oneHanded} getSwipeCommand={getSwipeCommand}
                    activeDirection={preview.command ? preview.direction : null}
                    selectedCommand={preview.command} hasTarget={Boolean(selectedInline)}
                    onSelect={() => {}} isDisabled={() => false} />
            </div>}
            <div hidden={Boolean(preview)} className={`mobile-terminal-grid${gridModeClass}`} role="group" aria-label="Command tiles. Tap to execute, drag to swipe 8 directions, hold to open deck.">
                {tiles.map((tile, index) => {
                    const isSuggested = 'suggestedKey' in tile;
                    const needsSync = abilitySyncStatus !== 'ready' && (tile.id === 'skills' || tile.id === 'spells');
                    const tileKey = isSuggested ? tile.suggestedKey : tile.id;
                    const activeKey = activeSwipe
                        ? ('suggestedKey' in activeSwipe.tile ? activeSwipe.tile.suggestedKey : activeSwipe.tile.id)
                        : null;
                    const isActiveTile = !bindMode && activeKey === tileKey;
                    const isSwiping = Boolean(isActiveTile && activeSwipe && activeSwipe.direction !== 'center');
                    const isHoldingCenter = Boolean(!bindMode && ((isActiveTile && activeSwipe?.direction === 'center') || (!isSwiping && !isSuggested && pressingTileId === tile.id)));
                    const primary = isSuggested
                        ? tile.suggestedCommand
                        : (tile.commands.find(cmd => cmd.command === tile.button.command) || (tile.id === 'skills' && !tile.button.command ? null : tile.commands[0]));
                    const displayCmd = isActiveTile && activeSwipe ? activeSwipe.command : primary;
                    const displayedTile = isActiveTile && activeSwipe ? activeSwipe.tile : tile;
                    const suggestedTarget = 'suggestedTarget' in displayedTile ? (displayedTile as SuggestedTerminalTile).suggestedTarget : undefined;
                    const fixedControlTarget = isSuggested && tile.suggestedKey === 'fixed-control' && displayCmd
                        && getTerminalAbilityGroup(displayCmd).id === 'control';
                    const matchingAbilityTarget = !isSwiping || !displayCmd || !['skills', 'spells'].includes(tile.id)
                        || (suggestedTarget?.scope !== 'self' && (getTerminalAbilityGroup(displayCmd).id === 'damage' || (isSuggested && ['sug-control', 'fixed-control'].includes(tile.suggestedKey) && getTerminalAbilityGroup(displayCmd).id === 'control')));
                    const commandTargets = displayCmd ? getValidTargetsForCommand(tile.id, displayCmd) : [];
                    const selectedTarget = displayCmd && !isMobileCommandTargetless(displayCmd, tile.id)
                        && (['skills', 'spells'].includes(tile.id) || isCommandTreeOffensiveTargetAction(displayCmd))
                        ? findSelectedTerminalTarget(commandTargets, selectedInline) : null;
                    const validSuggestedTarget = suggestedTarget ? findSelectedTerminalTarget(commandTargets, suggestedTarget) : undefined;
                    const pointedTarget = selectedTarget || (validSuggestedTarget && isSuggested && (tile.suggestedKey.startsWith('sug-') || (['fixed-fight', 'fixed-damage'].includes(tile.suggestedKey) && displayCmd && isCommandTreeOffensiveTargetAction(displayCmd)) || fixedControlTarget) && matchingAbilityTarget && displayCmd
                        && !isMobileCommandTargetless(displayCmd, tile.id) ? validSuggestedTarget : undefined);
                    const cmdSubtitle = isSwiping && !displayCmd ? '' : isSuggested || Boolean(pointedTarget)
                        ? formatSuggestedCmdSubtitle(displayCmd, isSuggested && ['fixed-fight', 'fixed-damage'].includes(tile.suggestedKey) ? undefined : pointedTarget)
                        : (displayCmd ? getTerminalCommandShortLabel(displayCmd).toLowerCase() : '—');
                    const pointedToken = pointedTarget ? getMobileTileTargetToken(pointedTarget) : undefined;
                    const targetInPreview = pointedToken && ((isSuggested && ['fixed-fight', 'fixed-damage'].includes(tile.suggestedKey))
                        || cmdSubtitle.toLowerCase().endsWith(` ${pointedToken.toLowerCase()}`)) ? pointedToken : undefined;
                    const previewParts = getMobileTerminalPreviewParts(cmdSubtitle, targetInPreview);
                    const previewTitle = targetInPreview && !cmdSubtitle.toLowerCase().endsWith(` ${targetInPreview.toLowerCase()}`)
                        ? `${cmdSubtitle} ${targetInPreview}` : cmdSubtitle;
                    const hasAnyCommand = tile.commands.length > 0 || isSuggested;
                    const baseHeading = isSuggested ? tile.suggestedLabel : tile.label;
                    const heading = tile.id === 'group' && groupCount > 0 ? `${baseHeading} (${groupCount})` : baseHeading;
                    const labelColor = isSuggested ? tile.suggestedAccent : tile.accent;
                    const swipeColor = (cmd: CustomButton) => tile.id === 'skills' || tile.id === 'spells'
                        ? getTerminalAbilityGroup(cmd).color : getCommandTextColor(cmd.command, cmd.setId);
                    const feedbackDirection = swipeFeedback?.tileKey === tileKey ? swipeFeedback.direction : null;
                    const liveDirection = isSwiping && activeSwipe?.deckGrid ? activeSwipe.direction : null;
                    const indicatorDirection = liveDirection || feedbackDirection;
                    const indicatorColor = liveDirection && activeSwipe?.command ? swipeColor(activeSwipe.command) : labelColor;

                    return (
                        <button
                            key={`${tileKey}:${index}`}
                            type="button"
                            className={`mobile-terminal-tile${needsSync ? ' is-awaiting-sync' : ''}${isSwiping ? ' is-swiping' : ''}${isHoldingCenter ? ' is-holding-center' : ''}${bindMode ? ' is-bind-selectable' : ''}${hasAnyCommand ? '' : ' is-dim'}`}
                            aria-label={needsSync ? `${heading}: tap to load abilities` : bindMode ? `Edit ${heading} bindings` : `${heading}: ${cmdSubtitle}${pointedTarget && isSuggested && ['fixed-fight', 'fixed-damage'].includes(tile.suggestedKey) ? ` ${getMobileTileTargetToken(pointedTarget)}` : ''}. Tap to execute, drag to swipe, hold to open actions and targets.`}
                            {...(bindMode ? { onClick: () => onPickBindTile?.(tile, index) } : handlers(tile, { deckGrid: !mobileSlimMode && !needsSync && supportsDeckPreview(tile.id), slimMode: mobileSlimMode }))}
                        >
                            {indicatorDirection && <span aria-hidden="true"
                                className={`mobile-terminal-tick tick-${indicatorDirection} is-lit`}
                                style={{ '--swipe-color': indicatorColor } as React.CSSProperties} />}
                            {!bindMode && isSwiping && activeSwipe && !activeSwipe.deckGrid && <span aria-hidden="true"
                                className={`mobile-terminal-dot dot-${activeSwipe.direction}`}
                                style={{ '--swipe-dot-color': labelColor } as React.CSSProperties} />}
                            <strong className="mobile-terminal-tile-label" style={{ color: labelColor }}>
                                {heading}
                            </strong>
                            <span className="mobile-terminal-tile-cmd" title={previewTitle}>
                                {needsSync ? 'tap to load' : <>{previewParts.command}{previewParts.target && <>{previewParts.command ? ' ' : ''}<span className="mobile-terminal-preview-target" style={pointedTarget ? { color: colorFor(pointedTarget) } : undefined}>{previewParts.target}</span></>}</>}
                            </span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
});
MobileTerminalDeckGrid.displayName = 'MobileTerminalDeckGrid';

// --- Prediction row ---
export const MobileTerminalPredictionRow = ({ suggestions, activeSwipe, swipeFeedback, bindMode, handlers, getFoodQuickTarget }: Pick<MobileTerminalDeckGridProps, 'suggestions' | 'activeSwipe' | 'swipeFeedback' | 'bindMode' | 'handlers' | 'getFoodQuickTarget'>) => {
    const predictions = usePredictionTransitions(suggestions || []);
    const selectedTarget = useUIStore(state => state.selectedTarget);
    const { colorFor } = useTerminalTargetColor();
    const workspaceOpen = useDesktopTargetWorkspaceStore(state => Boolean(state.request));
    const catalogState = useUIStore(state => state.popoverState);
    const catalogOpen = isCatalogInlineMenu(catalogState);
    const { executeCommand } = useCommandDispatch();
    const targetOpen = workspaceOpen || catalogOpen;
    const renderPrediction = ({ tile, leaving }: typeof predictions[number]) => {
            const active = activeSwipe && 'suggestedKey' in activeSwipe.tile && activeSwipe.tile.suggestedKey === tile.suggestedKey ? activeSwipe : null;
            const command = active ? active.command : tile.suggestedCommand;
            const target = tile.id === 'food' && command ? getFoodQuickTarget(command) : tile.suggestedTarget;
            const subtitle = active && !command ? '' : formatSuggestedCmdSubtitle(command, target);
            const targetToken = target ? getMobileTileTargetToken(target) : undefined;
            const targetInPreview = targetToken && subtitle.toLowerCase().endsWith(` ${targetToken.toLowerCase()}`) ? targetToken : undefined;
            const previewParts = getMobileTerminalPreviewParts(subtitle, targetInPreview);
            const liveDirection = active && active.direction !== 'center' ? active.direction : null;
            const feedbackDirection = swipeFeedback?.tileKey === tile.suggestedKey ? swipeFeedback.direction : null;
            const indicatorDirection = liveDirection || feedbackDirection;
            const indicatorColor = command ? getCommandTextColor(command.command, command.setId) : getPredictionCommandColor(tile.suggestedKey, '');
            return <button key={tile.suggestedKey} type="button" className={`mobile-terminal-suggestion prediction-animated${tile.suggestedKey === 'sug-mount' ? ' is-permanent-mount' : ''}${tile.suggestedKey === 'sug-take' ? ' is-hold-slide-loot' : ''}${tile.suggestedKey === 'sug-food' ? ' is-hold-slide-food' : ''}${leaving ? ' is-leaving' : ''}`}
                disabled={bindMode || leaving} aria-hidden={leaving || undefined} aria-label={`${tile.suggestedLabel}: ${subtitle}`} title={subtitle}
                onClick={tile.suggestedKey === 'sug-reply' ? () => focusVisibleCommandInput() : undefined}
                {...(!bindMode && !leaving ? handlers(tile, { scrollable: !['sug-mount', 'sug-take'].includes(tile.suggestedKey) }) : {})}>
                {indicatorDirection && <span aria-hidden="true"
                    className={`mobile-terminal-tick tick-${indicatorDirection} is-lit`}
                    style={{ '--swipe-color': indicatorColor } as React.CSSProperties} />}
                <strong className="mobile-terminal-suggestion-label" style={{ color: getPredictionCommandColor(tile.suggestedKey, command?.command || '') }}>
                    {tile.suggestedLabel}
                </strong>
                <span className="mobile-terminal-suggestion-command">
                    {previewParts.command}{previewParts.target && <>{previewParts.command ? ' ' : ''}<span className="mobile-terminal-preview-target" style={target ? { color: colorFor(target) } : undefined}>{previewParts.target}</span></>}
                </span>
            </button>;
    };
    const mount = predictions.find(entry => entry.tile.suggestedKey === 'sug-mount');
    const loot = predictions.find(entry => entry.tile.suggestedKey === 'sug-take');
    const visiblePredictions = getInlineCategoryAxes(selectedTarget?.category || '').isObject
        ? predictions.filter(({ tile }) => !/^bless(?:\s|$)/i.test(tile.suggestedCommand.command.trim()))
        : predictions;
    return <div className="mobile-terminal-suggestions mobile-terminal-prediction-row" aria-label="Context suggestions">
        <div id="mobile-terminal-inline-actions-slot" style={{display: targetOpen ? 'flex' : 'none', flex: '1 1 auto', minWidth: 0, overflowX: 'auto'}}>{catalogOpen && catalogState && <div className="mobile-inline-prediction-actions"><CatalogInlineActions state={catalogState} executeCommand={executeCommand} close={() => useUIStore.getState().setPopoverState(null)} /><button type="button" aria-label="Clear inline actions" onClick={() => useUIStore.getState().setPopoverState(null)}>x</button></div>}</div>
        {!targetOpen && mount && visiblePredictions.some(entry => entry.tile.suggestedKey === 'sug-mount') && <div className="mobile-terminal-pinned-mount">{renderPrediction(mount)}</div>}
        {!targetOpen && loot && <div className="mobile-terminal-pinned-loot">{renderPrediction(loot)}</div>}
        {!targetOpen && <div className="mobile-terminal-prediction-scroll">{visiblePredictions.filter(entry => !['sug-mount', 'sug-take'].includes(entry.tile.suggestedKey)).map(renderPrediction)}</div>}
    </div>;
};
