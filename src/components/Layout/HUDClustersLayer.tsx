/** @file HUDClustersLayer.tsx — Mobile map cluster, landscape line cluster, and custom button layer. */
import { GameButton } from "../Controls/GameButton/GameButton";

import React from 'react';
import { Plus, X, Grid } from 'lucide-react';
import { MapperCluster } from './HUD/MapperCluster';
import { GridOverlay } from '../Grid/GridOverlay';
import { LineCluster } from './HUD/LineCluster';
import { SpectatePanelHUD } from './HUD/SpectatePanelHUD';
import './KeyboardMapPreview.css';
import { useGame, useUI, useVitals } from '../../context/GameContext';

interface HUDClustersLayerProps {
    handleDragStart: (e: React.PointerEvent, id: string, type: string, force?: boolean) => void;
    wasDraggingRef: React.MutableRefObject<boolean>;
    commandPreview: string | null;
    setCommandPreview: React.Dispatch<React.SetStateAction<string | null>>;
    heldButton: any;
    heldButtonRef?: React.MutableRefObject<any>;
    setHeldButton: React.Dispatch<React.SetStateAction<any>>;
    btnGlow: { up: boolean, down: boolean };
    setBtnGlow: React.Dispatch<React.SetStateAction<{ up: boolean, down: boolean }>>;
    handleSend: (e?: React.FormEvent) => void;
    handleInputSwipe: (dir: any) => void;
}

// --- Vitals-Scoped Cluster ---
// Isolated so portrait mobile MapperCluster doesn't re-render on every HP/Mana/Move/Prompt tick.
const VitalsBoundHUDClusters: React.FC<{
    isLandscape: boolean;
    gameState: string;
    isReplaying: boolean;
    showControls: boolean;
    isKeyboardOpen: boolean;
    btn: any;
    handleDragStart: (e: React.PointerEvent, id: string, type: string, force?: boolean) => void;
    handleButtonClick: any;
    wasDraggingRef: React.MutableRefObject<boolean>;
    triggerHaptic: any;
    setPopoverState: any;
    executeCommand: any;
    setCommandPreview: React.Dispatch<React.SetStateAction<string | null>>;
    heldButton: any;
    setHeldButton: React.Dispatch<React.SetStateAction<any>>;
    joystick: any;
    isMobile: boolean;
}> = React.memo(({
    isLandscape, gameState, isReplaying, showControls, isKeyboardOpen, btn,
    handleDragStart, handleButtonClick, wasDraggingRef, triggerHaptic,
    setPopoverState, executeCommand, setCommandPreview, heldButton, setHeldButton,
    joystick, isMobile
}) => {
    const { target, activePrompt } = useVitals();

    return (
        <>
            {/* LineCluster is rendered beside the log in MainContentLayer on desktop.
                Here we only render it for landscape/mobile overlay modes. */}
            {/* Account/login screens use their own controls, regardless of Pro mode. */}
            {isLandscape && (gameState !== 'account' || isReplaying) && (
                <div className={`line-cluster-container ${(!showControls || isKeyboardOpen) && !btn.isEditMode ? 'hud-hidden' : ''}`}>
                    <LineCluster
                        isEditMode={btn.isEditMode}
                        handleDragStart={handleDragStart}
                        buttons={btn.buttons}
                        selectedButtonIds={btn.selectedButtonIds}
                        dragState={btn.dragState}
                        handleButtonClick={handleButtonClick}
                        wasDraggingRef={wasDraggingRef}
                        triggerHaptic={triggerHaptic}
                        setPopoverState={setPopoverState}
                        setEditingButtonId={btn.setEditingButtonId}
                        setSelectedIds={btn.setSelectedIds}
                        activePrompt={activePrompt as any}
                        executeCommand={executeCommand}
                        setCommandPreview={setCommandPreview}
                        heldButton={heldButton}
                        setHeldButton={setHeldButton}
                        joystick={joystick}
                        target={target}
                        isGridEnabled={btn.isGridEnabled}
                        gridSize={btn.gridSize}
                        setActiveSet={btn.setActiveSet}
                        setButtons={btn.setButtons}
                        isMobile={isMobile}
                    />
                </div>
            )}

            <div className="custom-buttons-layer">
                {btn.buttons.filter((b: any) => {
                    const isFromActiveSet = b.setId === btn.activeSet;
                    const isTactical = b.setId === 'Tactical';
                    const isInline = b.display === 'inline';
                    const isTriggered = b.isVisible === true && b.trigger?.enabled;
                    const isRogue = ['Score', 'Inv', 'Look', 'Combat', 'Set'].includes(b.label || '');

                    if (isTactical || isInline || isRogue) return false;
                    if (btn.isEditMode) return isFromActiveSet;
                    return isFromActiveSet || isTriggered;
                }).map((button: any) => (
                    <GameButton key={button.id} button={button} isEditMode={btn.isEditMode} isGridEnabled={btn.isGridEnabled} gridSize={btn.gridSize} isSelected={btn.selectedButtonIds.has(button.id)} dragState={btn.dragState} handleDragStart={handleDragStart} handleButtonClick={handleButtonClick} wasDraggingRef={wasDraggingRef} triggerHaptic={triggerHaptic} setPopoverState={setPopoverState} setEditButton={(b) => { btn.setEditingButtonId(b.id); if (!btn.selectedButtonIds.has(b.id)) btn.setSelectedIds(new Set([b.id])); }} activePrompt={activePrompt as any} executeCommand={executeCommand} setCommandPreview={setCommandPreview} setHeldButton={setHeldButton} heldButton={heldButton} joystick={{ isActive: joystick.joystickActive, currentDir: joystick.currentDir, isTargetModifierActive: joystick.isTargetModifierActive, setIsJoystickConsumed: joystick.setIsJoystickConsumed }} target={target} setActiveSet={btn.setActiveSet} setButtons={btn.setButtons} isMobile={isMobile} />
                ))}
            </div>
        </>
    );
});
VitalsBoundHUDClusters.displayName = 'VitalsBoundHUDClusters';

// --- Layer Root ---
export const HUDClustersLayer: React.FC<HUDClustersLayerProps> = React.memo(({
    handleDragStart, wasDraggingRef, setCommandPreview, heldButton, heldButtonRef, setHeldButton,
    handleSend, handleInputSwipe
}) => {
    const { characterName, btn, joystick, mapperRef, triggerHaptic, executeCommand, handleButtonClick, viewport, showControls, gameState, sessionMode } = useGame();
    const { setPopoverState } = useUI();
    const { isMobile, isLandscape, isKeyboardOpen } = viewport;

    const effectiveShowControls = showControls && (!isMobile || !isKeyboardOpen || btn.isEditMode);
    const isReplaying = sessionMode === 'replay';

    return (
        <>
            <GridOverlay isEditMode={btn.isEditMode} isGridEnabled={btn.isGridEnabled} gridSize={btn.gridSize} />

            {(isMobile && (gameState !== 'disconnected' || isReplaying)) && (
                <MapperCluster
                    uiPositions={btn.uiPositions}
                    isEditMode={btn.isEditMode}
                    handleDragStart={handleDragStart}
                    characterName={characterName || ''}
                    isMobile={isMobile}
                    mapperRef={mapperRef}
                    dragState={btn.dragState}
                    wasDraggingRef={wasDraggingRef}
                    heldButton={heldButton}
                    heldButtonRef={heldButtonRef}
                    setHeldButton={setHeldButton}
                    setCommandPreview={setCommandPreview}
                    handleSend={handleSend}
                    handleInputSwipe={handleInputSwipe}
                />
            )}

            <div className="hud-clusters-absolute-layer">
                {(effectiveShowControls || btn.isEditMode) && gameState !== 'disconnected' && (
                    <VitalsBoundHUDClusters
                        isLandscape={isLandscape}
                        gameState={gameState}
                        isReplaying={isReplaying}
                        showControls={showControls}
                        isKeyboardOpen={isKeyboardOpen}
                        btn={btn}
                        handleDragStart={handleDragStart}
                        handleButtonClick={handleButtonClick}
                        wasDraggingRef={wasDraggingRef}
                        triggerHaptic={triggerHaptic}
                        setPopoverState={setPopoverState}
                        executeCommand={executeCommand}
                        setCommandPreview={setCommandPreview}
                        heldButton={heldButton}
                        setHeldButton={setHeldButton}
                        joystick={joystick}
                        isMobile={isMobile}
                    />
                )}
            </div>

            {btn.isEditMode && (
                <>
                    <div className="grid-toggle-fab" onClick={(e) => { e.stopPropagation(); btn.setIsGridEnabled(!btn.isGridEnabled); }} title="Toggle Grid" style={{ zIndex: 7500 }}>
                        <Grid size={24} color={btn.isGridEnabled ? 'var(--accent)' : '#fff'} />
                    </div>
                    <div className="add-btn-fab" onClick={(e) => { e.stopPropagation(); btn.createButton(); }} style={{ zIndex: 7500 }}><Plus size={32} /></div>
                    <div className="exit-design-mode-fab" onClick={() => btn.setIsEditMode(false)} title="Exit Design Mode" style={{ zIndex: 7500 }}> <X size={32} /></div>
                </>
            )}

            <SpectatePanelHUD />
        </>
    );
});
HUDClustersLayer.displayName = 'HUDClustersLayer';
