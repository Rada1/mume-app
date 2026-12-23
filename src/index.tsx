import React, { lazy, Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useShallow } from 'zustand/react/shallow';
import { UiProfiler } from './components/Utility/UiProfiler';
import { createPortal } from 'react-dom';

import './index.css';
import './components/Messages/MessageLog.css';
import './components/Layout/ReadabilityMode.css';
import './components/Messages/MagicRipple.css';
import './components/Messages/ImmersionTextAnimations.css';
import './components/Messages/ChatWindow.css';
import './components/Messages/ChatTranscriptWindow.css';
import './components/Controls/Stats.css';
import './components/Controls/CustomButtons.css';
import './components/Controls/SwipeWheel.css';
import './components/Controls/Landscape.css';
import './components/Drawers/Drawers.css';
import './components/Modals/Modals.css';
import './components/css/Popovers.css';
import './components/css/InlinePopoverMobile.css';
import './components/css/InlineActionSequence.css';
import './components/css/InlinePopoverTraitGroups.css';
import './components/css/HelpGuides.css';
import './components/css/PremiumSwitch.css';
import './styles/effects.css';
import './styles/itemTierTargetText.css';

import { MainContentLayer } from './components/Layout/MainContentLayer';
import { MumeTwoMode } from './components/Layout/MumeTwoMode';
import { useModeStore } from './stores/useModeStore';
import { HUDClustersLayer } from './components/Layout/HUDClustersLayer';
import { DrawerManager } from './components/Drawers/DrawerManager';
import { ModalsLayer } from './components/Layout/ModalsLayer';
import { AtmosphericLayer } from './components/Layout/AtmosphericLayer';
import ErrorBoundary from './components/Utility/ErrorBoundary';
import { GameProvider, useGame, useUI, useHeldButton } from './context/GameContext';
import { MapperProvider } from './context/MapperContext';
import { SpatButtons } from './components/Controls/SpatButtons';
import { useSpatButtons } from './hooks/useSpatButtons';
import SwipeFeedbackOverlay from './components/Overlay/SwipeFeedbackOverlay';
import ObjectDragOverlay from './components/Overlay/ObjectDragOverlay';
import { AgentHUD } from './components/Utility/AgentHUD';
import { PerfHUD } from './components/Utility/PerfHUD';
import { useSettingsStore } from './stores/useSettingsStore';
import { useDisplayMode } from './hooks/useDisplayMode';
import { normalizeTerrain } from './utils/terrainUtils';
import { getZoneAmbientGlow, getZoneFrameColor } from './utils/zoneColors';
import { toThemeLinkedColor } from './utils/themeLinkedColors';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { canAccessShaper } from './shaper/access/shaperAccess';
import './styles/terminalPanels.css';
import './components/Messages/ClientPanelStack.css';
import './components/Messages/MobileDetailsPanel.css';
import './components/HUD/CommandMenuSurfaces.css';
import './components/HUD/MapTerminalDock.css';
import './styles/lightAnsiPalette.css';
import './styles/lightModeSurfaces.css';
import './styles/controlBorders.css';
import { cleanupDevServiceWorkers } from './utils/devServiceWorkerCleanup';
import { useZoneThemeSync } from './hooks/useZoneThemeSync';
import { useImmersionDamagePulse } from './hooks/useImmersionDamagePulse';
import { useScreenWakeLock } from './hooks/useScreenWakeLock';
import './styles/zoneFrame.css';
import './styles/immersionDamagePulse.css';
import './styles/classicMode.css';
import './styles/classicModeLayout.css';
import './styles/landscapeLayout.css';
import './styles/landscapeCommandSplit.css';
import './styles/landscapeCommandInfo.css';
import './components/HUD/ClientChrome.css';
import './styles/obsidianMode.css';
import './styles/obsidianPopovers.css';
import './styles/obsidianAccount.css';
import './styles/obsidianComposerGlow.css';
import './styles/obsidianRailLayout.css';
import './styles/obsidianMobileLayout.css';
import './styles/obsidianMobilePolish.css';
import './styles/obsidianMobileSocial.css';
import './styles/obsidianLandscapeLayout.css';
import './styles/obsidianParleyChat.css';
import './styles/obsidianCombatLog.css';
import './styles/retroMode.css';
import './styles/retroPromptComposer.css';
import './styles/retroDock.css';
import './styles/retroPopovers.css';
import './styles/retroGear.css';
import './styles/retroAccount.css';
import './styles/retroAccountInterface.css';
import './styles/retroMobile.css';
import './styles/retroPreferences.css';
import './styles/combatMissColors.css';
import './styles/inlineButtonTypography.css';
import './styles/combatActionOnly.css';
import './styles/neutralCommText.css';
import './styles/messageColorOverrides.css';
import './styles/vitalColorOverrides.css';
import './styles/retroDesktopCommands.css';
import './styles/retroTargetPopovers.css';
import './styles/retroCharacterPanels.css';
import './components/HUD/DesktopStatsOrganization.css';
import './styles/retroShop.css';
import './styles/retroRoomChips.css';
import './styles/retroPractice.css';
import './components/HUD/DesktopWorkspaceFill.css';
import './styles/retroMobileChat.css';
import './styles/retroPalettes.css';
import './styles/terminalControls.css';
import './styles/tutorialHintControls.css';
import './styles/obsidianLandscapeControls.css';
import './components/HUD/PortraitMapWidget.css';
import './components/HUD/MobileChromeOrder.css';
import './styles/obsidianLandscapeViewport.css';
import './components/HUD/MobileMapExpand.css';
import './components/HUD/MobileSlimMode.css';
import './styles/quietCommandBar.css';
import './components/Messages/MobileTextWrapping.css';
import './components/Messages/MobilePromptSurface.css';
import './styles/mobilePerformance.css';


// Note: numToWord, pluralize*, ARRIVE_REGEX etc. have been moved to src/hooks/useMessageLog.ts
import { useEffectTimerStore } from './stores/useEffectTimerStore';
import { useVitalsStore } from './stores/useVitalsStore';

const ShaperWorkspace = lazy(() => import('./shaper/components/ShaperWorkspace').then(module => ({ default: module.ShaperWorkspace })));
const ShaperAccessDialog = lazy(() => import('./shaper/components/ShaperAccessDialog').then(module => ({ default: module.ShaperAccessDialog })));

cleanupDevServiceWorkers();

if (typeof window !== 'undefined') {
    (window as any).useEffectTimerStore = useEffectTimerStore;
    (window as any).useVitalsStore = useVitalsStore;
}


const NOOP_MOUSE_UP = () => {};

const MudClient = () => {
    const {
        theme,
        accentColor,
        isLoading,
        telnet,
        btn,
        editor,
        containerRef,
        viewport,
        handleSend,
        handleInputSwipe,
        triggerHaptic,
        executeCommand,
        handleLogClick,
        handleLogDoubleClick,
        handleLogPointerDown,
        handleLogPointerUp,
        env,
        mumeEditState,
        setMumeEditState,
        handleSaveMumeEdit,
        isImmersionMode,
        isPerformanceMode,
        inCombat,
        isNewbieMode,
        commandPreview,
        setCommandPreview,
        gameState,
        currentTerrain,
        roomZone,
        accountState,
        sessionMode,
        activeSession,
        status
    } = useGame();

    const { heldButton, heldButtonRef, setHeldButton } = useHeldButton();
    const { setIsSetManagerOpen, popoverState, setUI, ui, setManagerSelectedSet, setIsSettingsOpen, setSettingsTab, setPopoverState } = useUI();

    const { isMobile, isKeyboardOpen, isLandscape, isRotatedLandscape, scrollContainerRef } = viewport;
    const isReplayAccountScreen = gameState === 'account' && sessionMode === 'replay';
    const displayGameState = isReplayAccountScreen ? 'playing' : gameState;
    const displayMode = useDisplayMode();
    const isClassicMode = useSettingsStore(s => s.isClassicMode);
    const mumeTwoEnabled = useSettingsStore(s => s.isMumeTwoMode);
    const activeView = useModeStore(s => s.activeView);
    const showMumeTwo = mumeTwoEnabled && gameState === 'playing' && sessionMode === 'live' &&
        activeSession !== 'spectate' && activeView === 'self';
    const isObsidianMode = useSettingsStore(s => s.isObsidianMode);
    const isRetroMode = useSettingsStore(s => s.isRetroMode);
    const categoryOverrides = useSettingsStore(s => s.categoryOverrides);
    const retroColorPalette = useSettingsStore(s => s.retroColorPalette);
    const retroLargeRoomNames = useSettingsStore(s => s.retroLargeRoomNames);
    const retroLargeInlineElements = useSettingsStore(s => s.retroLargeInlineElements);
    const retroPanelContainers = useSettingsStore(s => s.retroPanelContainers);
    const retroInlineButtonDottedUnderlines = useSettingsStore(s => s.retroInlineButtonDottedUnderlines);
    const retroShowResourceGains = useSettingsStore(s => s.retroShowResourceGains);
    const retroEquipmentColors = useSettingsStore(s => s.retroEquipmentColors);
    const retroVanillaEntityColors = useSettingsStore(s => s.retroVanillaEntityColors);
    const messageColorOverrides = useSettingsStore(s => s.messageColorOverrides);
    const largeEventLines = useSettingsStore(s => s.largeEventLines);
    const normalLogOpacity = useSettingsStore(s => s.normalLogOpacity);
    const combatActionColorOnly = useSettingsStore(s => s.combatActionColorOnly);
    const combatWordEmphasis = useSettingsStore(s => s.combatWordEmphasis);
    const neutralCommText = useSettingsStore(s => s.neutralCommText);
    const retroMatchCombatEntityColor = useSettingsStore(s => s.retroMatchCombatEntityColor);
    const retroMobileTerminalDeck = useSettingsStore(s => s.retroMobileTerminalDeck);
    const mobileSlimMode = useSettingsStore(s => s.mobileSlimMode);
    const isEdgeLightingEnabled = useSettingsStore(s => s.isEdgeLightingEnabled);
    const isReadabilityMode = useSettingsStore(s => s.isReadabilityMode);
    const isReadabilityInlineSelection = isMobile && isReadabilityMode && !!popoverState?.entityId &&
        (!popoverState.type || popoverState.type === 'menu') && popoverState.menuDisplay !== 'dial';
    const hasVisiblePopover = !!popoverState && !popoverState.sceneInlineTarget && !isReadabilityInlineSelection;
    const isImmersionTextAnimationsEnabled = useSettingsStore(s => s.isImmersionTextAnimationsEnabled);
    const keepScreenAwake = useSettingsStore(s => s.keepScreenAwake);
    useScreenWakeLock(keepScreenAwake);
    useZoneThemeSync();
    useImmersionDamagePulse(containerRef, isImmersionMode);

    useEffect(() => {
        const handleSettingsShortcut = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || (event.key !== ',' && event.code !== 'Comma')) return;
            event.preventDefault();
            setSettingsTab('general');
            setIsSettingsOpen(true);
        };
        window.addEventListener('keydown', handleSettingsShortcut, { capture: true });
        return () => window.removeEventListener('keydown', handleSettingsShortcut, { capture: true });
    }, [setIsSettingsOpen, setSettingsTab]);

    useEffect(() => {
        if (!isClassicMode) return;
        setUI(previous => ({ ...previous, mapExpanded: true, drawer: 'none', isDrawerPeeking: false, isMenuOpen: false }));
        setPopoverState(null);
        setIsSettingsOpen(false);
    }, [isClassicMode, setIsSettingsOpen, setPopoverState, setUI]);

    const [btnGlow, setBtnGlow] = useState({ up: false, down: false });
    const [returnToManager, setReturnToManager] = useState(false);

    const { handleDragStart, wasDraggingRef } = editor;

    const { spatButtons, setSpatButtons } = useSpatButtons(scrollContainerRef, triggerHaptic);

    // --- Global Mobile Focus Fix ---
    // This is the most aggressive way to prevent the "stuck focus" keyboard pop-up bug.
    // We listen for any touchstart on the entire document. If the touch is NOT on the input field,
    // we immediately blur the input field. This happens BEFORE the click/pointer events fire,
    // preventing the OS from thinking the user is interacting with a focused input.
    useEffect(() => {
        if (!isMobile) return;

        const handleGlobalTouch = (e: TouchEvent) => {
            const target = e.target as HTMLElement;
            // Don't blur if the user is actually trying to type, click the prompt, or interact with an active button
            if (
                target.tagName === 'INPUT' || 
                target.tagName === 'TEXTAREA' ||
                target.closest('.command-dock-input-main') ||
                target.classList.contains('cmd-prompt') || 
                target.closest('.input-form') ||
                target.closest('.command-suggestion-popup') ||
                target.closest('.client-shop-toggle') ||
                target.closest('.inline-btn') ||
                target.closest('.popover-item') ||
                target.closest('.mobile-chat-popover') ||
                target.closest('.message-log') ||
                target.closest('.message-log-container')
            ) {
                return;
            }

            const inputEl = document.querySelector('.input-field') as HTMLInputElement;
            if (inputEl && document.activeElement === inputEl) {
                // We use requestAnimationFrame to ensure the blur happens 
                // at the very start of the interaction cycle.
                requestAnimationFrame(() => {
                    inputEl.blur();
                    console.log('[Global] Force blurred input to prevent keyboard pop');
                });
            }
        };

        document.addEventListener('touchstart', handleGlobalTouch, { passive: true, capture: true });
        return () => {
            document.removeEventListener('touchstart', handleGlobalTouch, { capture: true });
        };
    }, [isMobile]);

    const { objectColor, playerColor, npcColor, targetColor, settingsTheme, fontFamily } = useSettingsStore(
        useShallow(s => ({
            objectColor: s.objectColor,
            playerColor: s.playerColor,
            npcColor: s.npcColor,
            targetColor: s.targetColor,
            settingsTheme: s.theme,
            fontFamily: s.fontFamily,
        }))
    );

    useEffect(() => {
        if (fontFamily) {
            document.documentElement.style.setProperty('--font-main', fontFamily);
            document.documentElement.style.setProperty('--font-mono', fontFamily);
        }
    }, [fontFamily]);

    // Sync popover state to body for CSS selector support across portals
    useEffect(() => {
        if (hasVisiblePopover) {
            document.body.classList.add('has-popover');
        } else {
            document.body.classList.remove('has-popover');
        }
        return () => document.body.classList.remove('has-popover');
    }, [hasVisiblePopover]);

    useEffect(() => {
        document.documentElement.style.setProperty('--accent', accentColor);
        const hex = accentColor.replace('#', '');
        const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
        const r = parseInt(full.substring(0, 2), 16);
        const g = parseInt(full.substring(2, 4), 16);
        const b = parseInt(full.substring(4, 6), 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
            document.documentElement.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
        }
    }, [accentColor]);

    useEffect(() => {
        document.documentElement.style.setProperty('--color-obj', toThemeLinkedColor(objectColor, settingsTheme) || objectColor);
    }, [objectColor, settingsTheme]);

    useEffect(() => {
        document.documentElement.style.setProperty('--color-player', toThemeLinkedColor(playerColor, settingsTheme) || playerColor);
    }, [playerColor, settingsTheme]);

    useEffect(() => {
        document.documentElement.style.setProperty('--color-npc', toThemeLinkedColor(npcColor, settingsTheme) || npcColor);
    }, [npcColor, settingsTheme]);

    useEffect(() => {
        const themedTargetColor = toThemeLinkedColor(targetColor, settingsTheme) || targetColor;
        document.documentElement.style.setProperty('--color-target', themedTargetColor);
        document.documentElement.style.setProperty('--target-color', themedTargetColor);
    }, [targetColor, settingsTheme]);


    useEffect(() => {
        if (btn.editingButtonId === null && returnToManager) {
            setIsSetManagerOpen(true);
            setReturnToManager(false);
        }
    }, [btn.editingButtonId, returnToManager, setIsSetManagerOpen]);





    const handleBackgroundClick = (e: React.MouseEvent) => {
        if (btn.isEditMode) {
            const target = e.target as HTMLElement;
            // Don't clear selection if clicking on a button, its handle, or a cluster
            if (target.closest('.custom-btn') ||
                target.closest('.hud-cluster') ||
                target.closest('.resize-handle') ||
                target.closest('.modal')) {
                return;
            }
            btn.setSelectedIds(new Set());
            btn.setEditingButtonId(null);
        }
    };

    const handleDoubleClick = useCallback(() => { }, []);

    const handleSendCallback = useCallback((e?: React.FormEvent) => {
        handleSend(e);
    }, [handleSend]);

    const handleConnect = useCallback(() => {
        telnet.connect();
    }, [telnet]);

    const appContainerStyle = useMemo<React.CSSProperties>(() => ({
        '--normal-log-opacity': normalLogOpacity / 100,
        ...Object.fromEntries(Object.entries(messageColorOverrides).map(([key, color]) => [`--message-color-${key}`, color])),
        ...(isImmersionMode ? {
            '--terrain-glow-color': getZoneAmbientGlow(displayGameState === 'account' ? null : roomZone),
            '--zone-frame-color': getZoneFrameColor(displayGameState === 'account' ? null : roomZone)
        } : {})
    } as React.CSSProperties), [normalLogOpacity, messageColorOverrides, isImmersionMode, displayGameState, roomZone]);

    // Tactical-targeting is now scoped to the message-log container (see MainContentLayer)
    // rather than the root .app-container, to bound style recalc to the log subtree.
    const isDrawerTargetingActive = !!heldButton
        && !heldButton.didFire
        && typeof heldButton.id === 'string'
        && (heldButton.id.startsWith('drawer-') || heldButton.id.startsWith('shop-'));

    return (
        <div
                    className={`app-container state-${displayGameState} ${displayGameState === 'playing' ? 'terminal-controls' : ''} stage-${isReplayAccountScreen ? 'none' : accountState?.stage || 'none'} ${theme}-mode ${isRetroMode ? `retro-mode retro-palette-${retroColorPalette}` : ''} ${categoryOverrides.flatMap(config => [config.bold === undefined ? '' : `inline-bold-${config.id}-${config.bold ? 'on' : 'off'}`, config.italic === undefined ? '' : `inline-italic-${config.id}-${config.italic ? 'on' : 'off'}`]).join(' ')} ${isRetroMode && retroLargeRoomNames ? 'retro-large-room-names' : ''} ${isRetroMode && retroLargeInlineElements ? 'retro-large-inline-elements' : ''} ${isRetroMode && retroPanelContainers ? 'retro-panel-containers' : ''} ${isRetroMode && retroInlineButtonDottedUnderlines ? 'retro-inline-button-dots' : ''} ${isRetroMode && !retroShowResourceGains ? 'retro-hide-resource-gains' : ''} ${isRetroMode && retroEquipmentColors ? 'retro-equipment-colors' : ''} ${isRetroMode && retroVanillaEntityColors ? 'retro-vanilla-entity-colors' : ''} ${Object.keys(messageColorOverrides).map(key => `message-color-${key}`).join(' ')} ${Object.keys(largeEventLines).filter(key => largeEventLines[key] && (messageColorOverrides[key] || ['hit', 'miss', 'damage', 'avoid'].includes(key))).map(key => `large-event-${key}`).join(' ')} ${combatActionColorOnly ? 'combat-action-only' : ''} ${!combatWordEmphasis ? 'no-combat-word-emphasis' : ''} ${neutralCommText ? 'neutral-comm-text' : ''} ${isRetroMode && retroMatchCombatEntityColor ? 'retro-combat-entity-match' : ''} ${displayGameState === 'playing' && isMobile && retroMobileTerminalDeck ? 'retro-mobile-terminal-deck' : ''} ${displayGameState === 'playing' && isMobile && retroMobileTerminalDeck && mobileSlimMode ? 'mobile-slim-mode' : ''} ${isObsidianMode && theme !== 'light' ? 'obsidian-mode' : ''} ${isImmersionMode ? 'immersion-mode' : ''} ${isImmersionMode && isEdgeLightingEnabled ? 'edge-lighting-enabled' : ''} ${isImmersionMode && isImmersionTextAnimationsEnabled ? 'immersion-text-animations-enabled' : ''} ${isPerformanceMode || isClassicMode ? 'performance-mode' : ''} ${isClassicMode ? 'classic-mode' : ''} ${isReadabilityMode && isMobile && displayGameState === 'playing' ? 'readability-mode' : ''} ${isMobile ? 'is-mobile' : 'is-desktop'} ${displayMode.isBrowser ? 'display-browser' : 'display-standalone'} ${isLandscape ? 'is-landscape' : ''} ${isRotatedLandscape ? 'is-rotated-landscape' : ''} ${btn.isEditMode ? 'edit-mode-active' : ''} ${isKeyboardOpen ? 'kb-open' : ''} ${hasVisiblePopover ? 'has-popover' : ''} ${ui.mapExpanded ? 'is-map-expanded' : ''} ${ui.drawer !== 'none' ? `has-drawer-open drawer-${ui.drawer}` : ''} ${isMobile && !isLandscape && ui.drawer !== 'none' ? 'drawer-open-portrait' : ''} ${inCombat ? 'in-combat' : ''} ${isNewbieMode ? 'newbie-mode' : ''} ${isDrawerTargetingActive ? 'drawer-targeting-active' : ''} terrain-${normalizeTerrain(currentTerrain || 'building')} ${currentTerrain?.trim() === '%' || /shallow/i.test(currentTerrain || '') ? 'terrain-glow-shallows' : ''} lighting-${env?.lighting || 'none'}`}
            style={appContainerStyle}
            ref={containerRef}
            onDragOver={(e: React.DragEvent) => {
                e.preventDefault();
                // If dragging an item/target near the right edge, peek the drawer
                if (e.clientX > window.innerWidth - 80) {
                    setUI(prev => {
                        if (prev.isDrawerPeeking) return prev;
                        return { ...prev, isDrawerPeeking: true };
                    });
                } else if (e.clientX < window.innerWidth - 150) {
                    setUI(prev => {
                        if (!prev.isDrawerPeeking) return prev;
                        return { ...prev, isDrawerPeeking: false };
                    });
                }

                // Add visual feedback to log container
                const target = e.target as HTMLElement;
                const logContainer = target.closest('.message-log-container');
                if (logContainer) {
                    logContainer.classList.add('drop-hover-active');
                }
            }}
            onDragLeave={(e: React.DragEvent) => {
                const target = e.target as HTMLElement;
                const logContainer = target.closest('.message-log-container');
                if (logContainer) {
                    logContainer.classList.remove('drop-hover-active');
                }
            }}
            onDragEnd={(e: React.DragEvent) => {
                setUI(prev => ({ ...prev, isDrawerPeeking: false }));
                const target = e.target as HTMLElement;
                const logContainer = document.querySelector('.message-log-container.drop-hover-active');
                if (logContainer) {
                    logContainer.classList.remove('drop-hover-active');
                }
            }}
            onDrop={(e: React.DragEvent) => {
                e.preventDefault();
                setUI(prev => ({ ...prev, isDrawerPeeking: false }));

                const logContainer = document.querySelector('.message-log-container.drop-hover-active');
                if (logContainer) {
                    logContainer.classList.remove('drop-hover-active');
                }

                const dataStr = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
                if (!dataStr) return;

                let data;
                try {
                    data = JSON.parse(dataStr);
                } catch (err) {
                    return; // Not our JSON payload
                }

                // Check if it's an item dropped from a drawer (inventory or eq) into the main view
                if (data && data.type === 'inline-btn' && data.context && (data.cmd === 'inventorylist' || data.cmd === 'equipmentlist' || data.cmd === 'item')) {
                    triggerHaptic(40);
                    executeCommand(`drop ${data.context}`);
                }
            }}
            onClick={handleBackgroundClick}
        >
            {showMumeTwo ? (
                <ErrorBoundary name="MUME 2.0">
                    <MumeTwoMode />
                </ErrorBoundary>
            ) : <>
            <div className="app-viewport-shell" style={{ flex: 1, position: 'relative' }}>
                {!isClassicMode && <ErrorBoundary name="Atmosphere"><UiProfiler id="Atmosphere"><AtmosphericLayer /></UiProfiler></ErrorBoundary>}
                <div className="app-header-glass-strip" aria-hidden="true" />

                <ErrorBoundary name="Main Content">
                    <UiProfiler id="Main content"><MainContentLayer
                        handleMouseUp={NOOP_MOUSE_UP}
                        handleLogPointerDown={handleLogPointerDown}
                        handleLogPointerUp={handleLogPointerUp}
                        handleSend={handleSendCallback}
                        handleInputSwipe={handleInputSwipe}
                        commandPreview={commandPreview}
                        mumeEditState={mumeEditState}
                        setMumeEditState={setMumeEditState}
                    /></UiProfiler>
                </ErrorBoundary>

                <ErrorBoundary name="HUD Controls">
                    <UiProfiler id="HUD controls"><HUDClustersLayer
                        handleDragStart={handleDragStart}
                        wasDraggingRef={wasDraggingRef}
                        commandPreview={commandPreview}
                        setCommandPreview={setCommandPreview}
                        heldButton={heldButton}
                        setHeldButton={setHeldButton}
                        btnGlow={btnGlow}
                        setBtnGlow={setBtnGlow}
                        handleSend={handleSendCallback}
                        handleInputSwipe={handleInputSwipe}
                    /></UiProfiler>
                </ErrorBoundary>

            </div>

            <ErrorBoundary name="Drawers & Map"><UiProfiler id="Drawers and map"><DrawerManager
                heldButton={heldButton}
                heldButtonRef={heldButtonRef}
                setHeldButton={setHeldButton}
                setCommandPreview={setCommandPreview}
            /></UiProfiler></ErrorBoundary>
            </>}


            {typeof document !== 'undefined' && createPortal(
                <ErrorBoundary name="Modals & Dialogs">
                    <div className={`modals-layer-wrapper ${isLandscape ? 'is-landscape' : ''} ${isRotatedLandscape ? 'is-rotated-landscape' : ''}`}>
                        <UiProfiler id="Modals"><ModalsLayer
                            isLoading={isLoading}
                            returnToManager={returnToManager}
                            setReturnToManager={setReturnToManager}
                            managerSelectedSet={ui.managerSelectedSet}
                            setManagerSelectedSet={setManagerSelectedSet}
                            connect={handleConnect}
                        /></UiProfiler>
                        <SwipeFeedbackOverlay />
                        <ObjectDragOverlay />
                    </div>
                </ErrorBoundary>,
                document.body
            )}

            {typeof document !== 'undefined' && ui.isShaperOpen && canAccessShaper() && createPortal(
                <ErrorBoundary name="Shaper Workspace">
                    <Suspense fallback={null}>
                        <ShaperWorkspace
                            onClose={() => setUI(prev => ({ ...prev, isShaperOpen: false }))}
                            onSendCommand={(cmd: string) => executeCommand(cmd)}
                            isConnected={status === 'connected'}
                            isEditorOpen={mumeEditState.isOpen}
                            onSaveEditor={handleSaveMumeEdit}
                        />
                    </Suspense>
                </ErrorBoundary>,
                document.body
            )}

            {typeof document !== 'undefined' && ui.isShaperAccessOpen && createPortal(
                <ErrorBoundary name="Shaper Access">
                    <Suspense fallback={null}>
                        <ShaperAccessDialog
                            onClose={() => setUI(prev => ({ ...prev, isShaperAccessOpen: false }))}
                            onGranted={() => setUI(prev => ({
                                ...prev,
                                isShaperAccessOpen: false,
                                isShaperOpen: true
                            }))}
                        />
                    </Suspense>
                </ErrorBoundary>,
                document.body
            )}


            {heldButton?.isLogDragging && createPortal(
                <div 
                    className="log-drag-ghost" 
                    style={{ 
                        left: heldButton.x, 
                        top: heldButton.y,
                        zIndex: 10000000
                    }}
                >
                    {heldButton.label || heldButton.baseCommand}
                </div>,
                document.body
            )}

            <AgentHUD />
            <PerfHUD />
        </div>
    );
};

const root = createRoot(document.getElementById('root')!);
root.render(
    <ErrorBoundary name="Application">
    <UiProfiler id="Client">
    <GameProvider>
        <UiProfiler id="Mapper provider subtree"><MapperProvider>
            <UiProfiler id="Client shell"><MudClient /></UiProfiler>
            <Analytics />
            <SpeedInsights />
        </MapperProvider></UiProfiler>
    </GameProvider>
    </UiProfiler>
    </ErrorBoundary>
);
