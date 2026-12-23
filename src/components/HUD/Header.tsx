/** @file Header.tsx — Space-free time and menu controls over the game log. */
import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Minus, MoreVertical, Plus, RefreshCw } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { useClientChromeMenu } from '../../hooks/useClientChromeMenu';
import { usePressAndHold } from '../../hooks/usePressAndHold';
import { useHeldPanelSecondTouch } from '../../hooks/useHeldPanelSecondTouch';
import { DesktopHoverPanel, useDesktopHoverPanels } from '../../hooks/useDesktopHoverPanels';
import { MobileHeaderTime } from './MobileHeaderTime';
import { ExpandedRoomDetails } from './ExpandedRoomDetails';
import { HeaderEnvironmentStrip } from './HeaderEnvironmentStrip';
import { ClientPanelMenu } from './ClientPanelMenu';
import { ClientSettingsMenu } from './ClientSettingsMenu';
import { MobileFullscreenButton } from './MobileFullscreenButton';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { useMapper } from '../../context/MapperContext';
import { useUIStore } from '../../stores/useUIStore';
import { useInputStore } from '../../stores/useInputStore';
import { useCommandShopStore } from '../../stores/useCommandShopStore';
import { findRoomShopkeeper } from '../../utils/shopkeeperUtils';
import { getShopRoomLabel } from '../../utils/shopRoomUtils';
import './ClientChrome.css';

// --- Compact client controls ---
const Header: React.FC<{ hideTime?: boolean; menuOnly?: boolean }> = ({ hideTime = false, menuOnly = false }) => {
    const { gameState, sessionMode, status, telnet, viewport, triggerHaptic, isSpectateMode, roomNpcs, entities, executeCommand } = useGame();
    const mapper = useMapper();
    const shopRoomId = String(mapper.currentRoomId || '').replace(/^m_/, '');
    const mapRoom = mapper.rooms[mapper.currentRoomId || ''] || mapper.rooms[`m_${shopRoomId}`] || mapper.rooms[shopRoomId];
    const preloadedRoom = mapper.preloadedCoordsRef.current?.[shopRoomId]
        ?? (mapRoom?.gmcpId ? mapper.preloadedCoordsRef.current?.[String(mapRoom.gmcpId)] : undefined);
    const atShop = Boolean(findRoomShopkeeper(roomNpcs, entities || {}) || getShopRoomLabel(mapper.currentRoomId, mapper.rooms, preloadedRoom));
    const menu = useClientChromeMenu();
    const menuId = useId();
    const activeReport = usePinnedGearReportStore(state => state.report);
    const shopOpen = useCommandShopStore(state => state.browsing);
    const peopleOpen = usePinnedGearReportStore(state => state.peopleOpen);
    const desktopDeckMinimized = usePinnedGearReportStore(state => state.desktopDeckMinimized);
    const desktopRightPanelHidden = usePinnedGearReportStore(state => state.desktopRightPanelHidden);
    const activePeople = useCommandPanelStore(state => state.utilityToggleRequest?.panel);
    const playing = !menuOnly && (gameState !== 'account' || sessionMode === 'replay');
    const isMobilePlaying = Boolean(viewport?.isMobile && playing);
    const isDesktopPlaying = Boolean(!viewport?.isMobile && playing);
    useHeldPanelSecondTouch(isMobilePlaying);
    const [portraitToggles, setPortraitToggles] = React.useState<HTMLElement | null>(null);
    const [desktopMapSurface, setDesktopMapSurface] = React.useState<HTMLElement | null>(null);
    React.useEffect(() => {
        document.documentElement.classList.toggle('desktop-right-panel-hidden', isDesktopPlaying && desktopRightPanelHidden);
        return () => document.documentElement.classList.remove('desktop-right-panel-hidden');
    }, [isDesktopPlaying, desktopRightPanelHidden]);
    React.useEffect(() => {
        const update = () => setPortraitToggles(document.getElementById('portrait-panel-toggles') || document.getElementById('landscape-panel-toggles'));
        update();
        const observer = new MutationObserver(update);
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, []);
    React.useEffect(() => {
        if (!isDesktopPlaying) {
            setDesktopMapSurface(null);
            return;
        }
        const update = () => setDesktopMapSurface(document.querySelector<HTMLElement>('.left-drawer-stack .map-drawer-desktop .drawer-content'));
        update();
        const observer = new MutationObserver(update);
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, [isDesktopPlaying]);
    const togglePanel = (panel: 'group' | 'players' | 'equipment' | 'inventory' | 'shop' | 'practice') => {
        triggerHaptic?.(12);
        if (panel !== 'shop' && useCommandShopStore.getState().browsing) {
            useCommandShopStore.getState().closeCatalog();
            useUIStore.getState().setIsShopOpen(false);
        }
        if (panel === 'group' || panel === 'players') {
            usePinnedGearReportStore.getState().close();
            useCommandPanelStore.getState().requestUtilityToggle(panel);
        } else if (panel === 'shop') {
            if (useCommandShopStore.getState().browsing) {
                useCommandShopStore.getState().closeCatalog();
                useUIStore.getState().setIsShopOpen(false);
            } else {
                usePinnedGearReportStore.getState().close();
                usePinnedGearReportStore.getState().setPeopleOpen(false);
                useUIStore.getState().setIsShopOpen(true);
                const state = useCommandPanelStore.getState();
                if (viewport?.isMobile) state.setIsMobileGuideOpen(true);
                else state.setIsOpen(true);
                state.requestShopOpen();
                state.requestTargetSection('shop');
            }
        } else if (panel === 'practice') {
            usePinnedGearReportStore.getState().close();
            usePinnedGearReportStore.getState().setPeopleOpen(false);
            useCommandShopStore.getState().closeCatalog();
            useUIStore.getState().setIsShopOpen(false);
            const state = useCommandPanelStore.getState();
            if (viewport?.isMobile) state.setIsMobileGuideOpen(true);
            else state.setIsOpen(true);
            state.requestPracticeOpen();
            state.requestTargetSection('practice');
        } else {
            if (viewport?.isMobile && useCommandShopStore.getState().browsing) {
                useCommandShopStore.getState().closeCatalog();
                useUIStore.getState().setIsShopOpen(false);
            }
            usePinnedGearReportStore.getState().setPeopleOpen(false);
            usePinnedGearReportStore.getState().toggle(panel);
        }
    };
    type Panel = 'group' | 'players' | 'equipment' | 'inventory' | 'shop' | 'practice';
    const openHeldPanel = (panel: Panel) => {
        if (panel === 'group' || panel === 'players') {
            triggerHaptic?.(12);
            usePinnedGearReportStore.getState().close();
            useCommandPanelStore.getState().requestUtilityToggle(panel, true);
        } else if (panel === 'practice') {
            togglePanel(panel);
        } else if (panel === 'shop') {
            if (!useCommandShopStore.getState().browsing) togglePanel(panel);
        } else if (usePinnedGearReportStore.getState().report !== panel) {
            togglePanel(panel);
        }
    };
    const closeHeldPanel = (panel: Panel) => {
        if (panel === 'group' || panel === 'players') {
            usePinnedGearReportStore.getState().setPeopleOpen(false);
        } else if (panel === 'practice') {
            useCommandPanelStore.getState().requestPracticeClose();
        } else if (panel === 'shop') {
            useCommandShopStore.getState().closeCatalog();
            useUIStore.getState().setIsShopOpen(false);
        } else if (usePinnedGearReportStore.getState().report === panel) {
            usePinnedGearReportStore.getState().close();
        }
    };
    const closeHoverPanels = React.useCallback(() => {
        const gearStore = usePinnedGearReportStore.getState();
        if (gearStore.report) gearStore.close();
        if (gearStore.peopleOpen && useCommandPanelStore.getState().utilityToggleRequest?.panel === 'players') {
            gearStore.setPeopleOpen(false);
        }
        useCommandPanelStore.getState().requestPracticeClose();
    }, []);
    const { hoverProps } = useDesktopHoverPanels({
        isDesktopPlaying,
        isSpectateMode,
        openPanel: openHeldPanel as (panel: DesktopHoverPanel) => void,
        closeHoverPanels,
    });
    const hold = usePressAndHold<Panel>(openHeldPanel, closeHeldPanel, isMobilePlaying, 200);
    const panelGesture = (panel: Panel) => ({
        ...(panel === 'equipment' || panel === 'inventory' || panel === 'players' || panel === 'practice'
            ? hoverProps(panel)
            : {}),
        onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => hold.onPointerDown(panel, event),
        onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => { if (isMobilePlaying) event.preventDefault(); },
        onClick: () => {
            if (hold.shouldSuppressClick(panel)) return;
            if (!isMobilePlaying) { togglePanel(panel); return; }
            triggerHaptic?.(12);
            if (panel === 'shop') {
                useInputStore.getState().setInput('list ');
                document.getElementById('mud-input')?.focus();
                return;
            }
            executeCommand(panel === 'players' ? 'who' : panel);
        },
    });

    const close = () => menu.setOpen(false);
    return <div className={`client-chrome${menuOnly ? ' client-chrome-account-menu' : ''}`} aria-label="Client controls">
        {viewport?.isMobile && <MobileFullscreenButton />}
        {(isMobilePlaying || isDesktopPlaying) && (() => {
            const landscapeShortcuts = isMobilePlaying && viewport?.isLandscape;
            const shopButton = (isMobilePlaying || isDesktopPlaying) && atShop && <button type="button" className="client-gear-toggle client-shop-toggle" disabled={isSpectateMode} aria-pressed={shopOpen}
                {...panelGesture('shop')}>Shop</button>;
            const practiceButton = <button type="button" className="client-gear-toggle" disabled={isSpectateMode}
                {...panelGesture('practice')}>Practice</button>;
            const scoreButton = isMobilePlaying && <button type="button" className="client-gear-toggle" disabled={isSpectateMode}
                title="Run score and refresh health, mana and movement"
                onClick={() => { triggerHaptic?.(12); executeCommand('score'); }}>Score</button>;
            const statButton = isMobilePlaying && <button type="button" className="client-gear-toggle" disabled={isSpectateMode}
                title="Run stat and refresh combat values"
                onClick={() => { triggerHaptic?.(12); executeCommand('stat'); }}>Stat</button>;
            const toggles = <>
                <div className="client-mobile-people-toggles" role="group" aria-label="Group and Players">
                    {(['group', 'players'] as const).map(panel => (
                        <button
                            key={panel}
                            type="button"
                            className="client-gear-toggle"
                            disabled={isSpectateMode}
                            aria-pressed={peopleOpen && activePeople === panel}
                            {...panelGesture(panel)}
                        >
                            {panel === 'group' ? 'Group' : 'Who'}
                        </button>
                    ))}
                    {isMobilePlaying && <button type="button" className="client-gear-toggle" disabled={isSpectateMode}
                        onClick={() => { triggerHaptic?.(12); executeCommand('where'); }}>Where</button>}
                    {!landscapeShortcuts && scoreButton}
                    {!landscapeShortcuts && statButton}
                    {landscapeShortcuts && shopButton}
                    {landscapeShortcuts && practiceButton}
                </div>
                <div className="client-mobile-gear-toggles" role="group" aria-label="Equipment and Inventory">
                    {(['equipment', 'inventory'] as const).map(report => (
                        <button
                            key={report}
                            type="button"
                            className="client-gear-toggle"
                            disabled={isSpectateMode}
                            aria-pressed={activeReport === report}
                            {...panelGesture(report)}
                        >
                            {report === 'equipment' ? 'Equipment' : 'Inventory'}
                        </button>
                    ))}
                    {landscapeShortcuts && scoreButton}
                    {landscapeShortcuts && statButton}
                    {!landscapeShortcuts && shopButton}
                    {!landscapeShortcuts && practiceButton}
                </div>
            </>;
            return isDesktopPlaying ? createPortal(<>
                <button type="button" className="desktop-right-panel-toggle"
                    aria-pressed={!desktopRightPanelHidden}
                    title={desktopRightPanelHidden ? 'Show status and panels' : 'Hide status and panels'}
                    onClick={() => usePinnedGearReportStore.getState().toggleDesktopRightPanel()}>
                    {desktopRightPanelHidden ? 'Side +' : 'Side −'}
                </button>
                <div className="desktop-top-right-toggles">
                    {toggles}
                </div>
                <button
                    type="button"
                    className="desktop-deck-corner-toggle"
                    aria-pressed={!desktopDeckMinimized}
                    aria-label={desktopDeckMinimized ? 'Show command deck' : 'Minimize command deck'}
                    title={desktopDeckMinimized ? 'Show command deck' : 'Minimize command deck'}
                    onClick={() => usePinnedGearReportStore.getState().toggleDesktopDeckMinimized()}
                >
                    {desktopDeckMinimized
                        ? <Plus size={13} strokeWidth={2} aria-hidden="true" />
                        : <Minus size={13} strokeWidth={2} aria-hidden="true" />}
                </button>
            </>, document.body) : portraitToggles ? createPortal(toggles, portraitToggles) : toggles;
        })()}
        {playing && !hideTime && !viewport?.isMobile && desktopMapSurface && createPortal(<details className="client-time-control desktop-map-time-control">
            <summary className="client-time-chip" aria-label="Time and environment details">
                <MobileHeaderTime />
                <span className="client-time-expanded-clock"><MobileHeaderTime expanded /></span>
                <HeaderEnvironmentStrip showTime={false} roomTerrainOnly />
                <ChevronDown className="client-time-chevron" size={12} strokeWidth={1.5} aria-hidden="true" />
            </summary>
            <div className="client-time-expanded">
                <HeaderEnvironmentStrip showTime={false} weatherOnly />
                <ExpandedRoomDetails />
            </div>
        </details>, desktopMapSurface)}
        <button ref={menu.buttonRef} type="button" className="client-menu-trigger" aria-label="Client menu"
            aria-haspopup="dialog" aria-expanded={menu.isOpen} aria-controls={menuId}
            onClick={() => menu.setOpen(!menu.isOpen)}><MoreVertical size={19} /></button>
        {createPortal(<div ref={menu.menuRef} id={menuId} popover="auto" className="client-menu-popover"
            role="dialog" aria-label="Client menu"
            onToggle={event => { if (event.newState === 'closed' && menu.isOpen) menu.setOpen(false); }}>
            <div className="client-menu-heading"><strong>Client menu</strong><button type="button" onClick={close} aria-label="Close client menu">×</button></div>
            {status === 'disconnected' && <button type="button" className="client-reconnect" onClick={() => { telnet.connect(); close(); }}><RefreshCw size={16} />Reconnect</button>}
            {playing && <ClientPanelMenu close={close} />}
            <ClientSettingsMenu close={close} />
        </div>, document.body)}
    </div>;
};
export default React.memo(Header);
