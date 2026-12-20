/** @file ModalsLayer.tsx — Client modal and popover hosts. */
import React from 'react';
import { DesktopTargetWorkspaceHost } from '../Popovers/DesktopTargetWorkspace';
import EditButtonModal from '../Modals/EditButtonModal';
import { PopoverManager } from '../Popovers/PopoverManager';
import { DrawerManager } from '../Drawers/DrawerManager';
import { useGame, useUI, useVitals } from '../../context/GameContext';
import { KeywordEditModal } from '../Modals/KeywordEditModal';
import { LibraryModal } from '../Modals/LibraryModal';
import { extractMumeKeyword } from '../../utils/gameUtils';
import { isDesktopTargetWorkspaceRequest } from '../../utils/popoverPanelUtils';



const SettingsModal = React.lazy(() => import('../Modals/SettingsModal'));
const SetManagerModal = React.lazy(() => import('../Modals/SetManagerModal'));

interface ModalsLayerProps {
    isLoading: boolean;
    returnToManager: boolean;
    setReturnToManager: (val: boolean) => void;
    managerSelectedSet: string | null;
    setManagerSelectedSet: (val: string | null) => void;
    connect: () => void;
}

export const ModalsLayer: React.FC<ModalsLayerProps> = React.memo(({
    isLoading,
    returnToManager,
    setReturnToManager,
    managerSelectedSet,
    setManagerSelectedSet,
    connect
}) => {
    const {
        inlineCategories,
        setInlineCategories,
        customTraits,
        setCustomTraits,
        connectionUrl,
        setConnectionUrl,
        exportSettings,
        exportSettingsFile,
        importSettings,
        loginName,
        setLoginName,
        loginPassword,
        setLoginPassword,
        soundTriggers,
        setSoundTriggers,
        newSoundPattern,
        setNewSoundPattern,
        newSoundRegex,
        setNewSoundRegex,
        handleSoundUpload,
        btn,
        displayInventoryLines,
        statsLines,
        scoreLines,
        displayEqLines,
        executeCommand,
        handleButtonClick,
        roomPlayers,
        roomNpcs,
        roomItems,
        entities,
        registerEntity,
        selectedObjectIds,
        toggleObjectSelection,
        clearObjectSelection,
        triggerHaptic,
        addMessage,
        setSettings,
        autoConnect,
        setAutoConnect,
        status,
        isImmersionMode,
        setIsImmersionMode,
        favorites,
        setFavorites,
        objectColor,
        playerColor,
        npcColor,
        roomColor,
        isPerformanceMode,
        setIsPerformanceMode,
        autoSaveSessions,
        setAutoSaveSessions,
        parley,
        setParley,
        whoList,
        refreshLogHighlights,
        practice,
        abilities,
        openKeywordEdit,
        keywordEditState, setKeywordEditState,
        setKeywordOverride, removeKeywordOverride,
        keywordOverrides,
        keywordFailureBanner, setKeywordFailureBanner,
        gameState,
        accountState,
        setAccountState,
        viewport,
        fontFamily,
        setFontFamily,
        currentTerrain,
    } = useGame() as any;

    const { setTarget, characterInfo, groupMembers } = useVitals();

    const {
        isSettingsOpen,
        setIsSettingsOpen,
        settingsTab,
        setSettingsTab,
        isLibraryOpen,
        setIsLibraryOpen,
        setIsSetManagerOpen,
        popoverState,
        setPopoverState,
        ui,
        setUI,
        handleTabClick,
        setGearTab,
        setCharTab
    } = useUI();

    const popoverRef = React.useRef<HTMLDivElement>(null);

    // Global click-outside to close popovers
    React.useEffect(() => {
        const handleClickOutside = (event: PointerEvent) => {
            if (!popoverState || popoverState.sceneInlineTarget) return;
            if (popoverState.type === 'help-card') return; // Exclude help card from global click-outside closure
            // Floating inspection reports stay open while other client panels are used.
            if (document.querySelector('[data-floating-panel="details"]')) return;
            const target = event.target as Node;

            if (isDesktopTargetWorkspaceRequest(popoverState) && target instanceof Element &&
                (!target.closest('.message-log') || target.closest('.command-dock-row, .command-tree-v2, .mobile-terminal-top-rows, .mobile-terminal-grid, .movement-pad'))) return;

            // Don't close if clicking inside the popover
            // Don't close if clicking inside the popover or on an inline button
            if (popoverRef.current && popoverRef.current.contains(target)) return;
            if (target instanceof Element && target.closest('.desktop-target-workspace, .mobile-inline-prediction-actions, .mobile-prediction-inline-actions')) return;
            if (target instanceof Element && (target.closest('.mobile-terminal-strip') || target.closest('.mobile-terminal-entity-sheet'))) return;
            if (target instanceof HTMLElement && target.closest('.unified-command-panel')) return;
            if (target instanceof HTMLElement && (target.closest('.inline-btn') || target.closest('.popover-inspection-panel'))) return;

            // Dial menus use a different overlay logic, but we still need to prevent execution
            if (popoverState.menuDisplay === 'dial') {
                const dialOverlay = document.querySelector('.dial-menu-overlay');
                const dialCenter = document.querySelector('.dial-menu-center');
                if (dialCenter && dialCenter.contains(target)) return;
                if (dialOverlay && !dialOverlay.contains(target)) {
                    (window as any).popoverIsClosing = true;
                    setPopoverState(null);
                    setTimeout(() => { (window as any).popoverIsClosing = false; }, 300);
                }
            } else {
                (window as any).popoverIsClosing = true;
                setPopoverState(null);
                setTimeout(() => { (window as any).popoverIsClosing = false; }, 300);
            }
        };

        window.addEventListener('pointerdown', handleClickOutside, { capture: true });
        return () => window.removeEventListener('pointerdown', handleClickOutside, { capture: true });
    }, [popoverState, setPopoverState, viewport.isMobile]);



    return (
        <>
            {isSettingsOpen && (
                <React.Suspense fallback={null}>
                <SettingsModal
                    connectionUrl={connectionUrl}
                    setConnectionUrl={setConnectionUrl}
                    exportSettings={() => exportSettingsFile(btn.rawButtons)}
                    importSettings={(e) => importSettings(e, setIsSettingsOpen)}
                    isLoading={isLoading}
                    newSoundPattern={newSoundPattern}
                    setNewSoundPattern={setNewSoundPattern}
                    newSoundRegex={newSoundRegex}
                    setNewSoundRegex={setNewSoundRegex}
                    handleSoundUpload={handleSoundUpload}
                    soundTriggers={soundTriggers}
                    setSoundTriggers={setSoundTriggers}
                    resetButtons={btn.resetToDefaults}
                    connect={connect}
                    loginName={loginName}
                    setLoginName={setLoginName}
                    loginPassword={loginPassword}
                    setLoginPassword={setLoginPassword}
                    autoConnect={autoConnect}
                    setAutoConnect={setAutoConnect}
                    isImmersionMode={isImmersionMode}
                    setIsImmersionMode={setIsImmersionMode}
                    isPerformanceMode={isPerformanceMode}
                    setIsPerformanceMode={setIsPerformanceMode}
                    autoSaveSessions={autoSaveSessions}
                    setAutoSaveSessions={setAutoSaveSessions}
                    fontFamily={fontFamily}
                    setFontFamily={setFontFamily}
                    isEditMode={btn.isEditMode}
                    setIsEditMode={btn.setIsEditMode}
                    isGridEnabled={btn.isGridEnabled}
                    setIsGridEnabled={btn.setIsGridEnabled}
                    createButton={btn.createButton}
                    setIsSetManagerOpen={setIsSetManagerOpen}
                />
                </React.Suspense>
            )}

            {btn.editingButtonId && (() => {
                const editingButton = btn.rawButtons.find(b => b.id === btn.editingButtonId);
                if (!editingButton) return null;
                return (
                    <EditButtonModal
                        editingButton={editingButton}
                        setEditingButtonId={btn.setEditingButtonId}
                        deleteButton={btn.deleteButton}
                        setButtons={btn.setButtons}
                        availableSets={btn.availableSets}
                        selectedButtonIds={btn.selectedButtonIds}
                    />
                );
            })()}

            {btn.isEditMode && btn.isGridEnabled && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    pointerEvents: 'none',
                    zIndex: 5,
                    backgroundImage: `
                        linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(255,255,255,0.1) 1px, transparent 1px)
                    `,
                    backgroundSize: `${btn.gridSize}% ${btn.gridSize}%`
                }} />
            )}

            {ui.setManagerOpen && (
                <React.Suspense fallback={null}>
                <SetManagerModal
                    buttons={btn.rawButtons}
                    availableSets={btn.availableSets}
                    onClose={() => setIsSetManagerOpen(false)}
                    onEditButton={(id, currentSet) => {
                        setManagerSelectedSet(currentSet);
                        setReturnToManager(true);
                        setIsSetManagerOpen(false);
                        btn.setEditingButtonId(id);
                    }}
                    onDeleteButton={btn.deleteButton}
                    onDeleteSet={btn.deleteSet}
                    onCreateButton={btn.createButton}
                    combatSet={btn.combatSet}
                    defaultSet={btn.defaultSet}
                    onSetCombatSet={btn.setCombatSet}
                    onSetDefaultSet={btn.setDefaultSet}
                    lastSelectedSet={managerSelectedSet}
                    onSelectedSetChange={setManagerSelectedSet}
                    isGridEnabled={btn.isGridEnabled}
                    onToggleGrid={btn.setIsGridEnabled}
                    gridSize={btn.gridSize}
                    onGridSizeChange={btn.setGridSize}
                    isSmartPopulateEnabled={btn.isSmartPopulateEnabled}
                    onToggleSmartPopulate={btn.setIsSmartPopulateEnabled}
                    setSettings={btn.setSettings}
                    setSetSettings={btn.setSetSettings}
                    inlineCategories={inlineCategories}
                    setInlineCategories={setInlineCategories}
                />
                </React.Suspense>
            )}

            <DesktopTargetWorkspaceHost/>
            <PopoverManager
                popoverState={popoverState?.sceneInlineTarget ? null : popoverState}
                setPopoverState={setPopoverState}
                popoverRef={popoverRef}
                buttons={btn.buttons}
                setButtons={btn.setButtons}
                availableSets={btn.availableSets}
                executeCommand={executeCommand}
                addMessage={addMessage}
                setTarget={setTarget}
                handleButtonClick={handleButtonClick}
                triggerHaptic={triggerHaptic}
                roomPlayers={roomPlayers}
                roomNpcs={roomNpcs}
                groupMembers={groupMembers}
                roomItems={roomItems}
                inventoryLines={displayInventoryLines}
                eqLines={displayEqLines}
                setSettings={setSettings || {}}
                inlineCategories={inlineCategories}
                setInlineCategories={setInlineCategories}
                customTraits={customTraits}
                setCustomTraits={setCustomTraits}
                favorites={favorites}
                setFavorites={setFavorites}
                parley={parley}
                setParley={setParley}
                whoList={whoList}
                refreshLogHighlights={refreshLogHighlights}
                practice={practice}
                openKeywordEdit={openKeywordEdit}
                entities={entities}
                registerEntity={registerEntity}
                selectedObjectIds={selectedObjectIds}
                toggleObjectSelection={toggleObjectSelection}
                clearObjectSelection={clearObjectSelection}
                keywordOverrides={keywordOverrides}
                accountState={accountState}
                setAccountState={setAccountState}
                characterInfo={characterInfo}
                abilities={abilities || {}}
                practiceData={practice?.practiceData ?? null}
                handleTabClick={handleTabClick}
                setGearTab={setGearTab}
                setCharTab={setCharTab}
                playerColor={playerColor}
                npcColor={npcColor}
                objectColor={objectColor}
                roomColor={roomColor}
                currentTerrain={currentTerrain}
                isMobile={viewport.isMobile}
            />




            {keywordEditState && (
                <KeywordEditModal
                    context={keywordEditState.context}
                    displayText={keywordEditState.displayText}
                    currentKeyword={keywordOverrides?.[keywordEditState.context] ?? extractMumeKeyword(keywordEditState.context)}
                    hasOverride={!!(keywordOverrides?.[keywordEditState.context])}
                    onSave={(kw: string) => { setKeywordOverride(keywordEditState.context, kw); setKeywordEditState(null); }}
                    onReset={() => { removeKeywordOverride(keywordEditState.context); setKeywordEditState(null); }}
                    onClose={() => setKeywordEditState(null)}
                />
            )}

            {keywordFailureBanner && (
                <div
                    style={{
                        position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)',
                        background: 'rgba(20,20,30,0.95)', border: '1px solid rgba(255,180,50,0.5)',
                        color: 'rgba(255,200,80,1)', padding: '10px 18px', borderRadius: 10,
                        fontSize: '0.85rem', zIndex: 50000, cursor: 'pointer', maxWidth: 320,
                        textAlign: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.6)'
                    }}
                    onClick={() => { openKeywordEdit(keywordFailureBanner.context, keywordFailureBanner.displayText); setKeywordFailureBanner(null); }}
                >
                    ⚠ Keyword "{keywordFailureBanner.context}" not found — tap to fix
                </div>
            )}

            {isLibraryOpen && (
                <LibraryModal
                    isOpen={isLibraryOpen}
                    onClose={() => setIsLibraryOpen(false)}
                />
            )}

        </>
    );
});
ModalsLayer.displayName = 'ModalsLayer';
