/** @file RoomLootQueue.tsx — Persistent room loot entry point. */
import React from 'react';
import { createPortal } from 'react-dom';
import { BedDouble, Coins, Compass, Store } from 'lucide-react';
import { useScavengeLootSlotStore } from '../../stores/useScavengeLootSlotStore';
import { useKillPromptStore } from '../../stores/useKillPromptStore';
import { useActiveRoom } from '../../stores/useActiveGameState';
import { useModeStore } from '../../stores/useModeStore';
import { useVitalsStore } from '../../stores/useVitalsStore';
import { useUIStore } from '../../stores/useUIStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { useGearPanelStore } from '../../stores/useGearPanelStore';
import { useMapper } from '../../context/MapperContext';
import { getShopRoomLabel } from '../../utils/shopRoomUtils';
import { getGuildClassFromFlags } from '../../utils/practiceClassCatalog';
import { hasRoamingGuildmaster } from '../../utils/roamingGuildmasters';
import { getRoomCorpseTargetSuggestions } from '../../objects/roomTargetSuggestions';
import { getCorpseCommandKeyword } from '../../objects/objectTargetModel';
import { getMountTargetSuggestions } from '../../utils/commandSuggestionUtils';
import { RoomLootPanel } from './RoomLootPanel';
import { useCorpseLootActions } from '../../hooks/useCorpseLootActions';
import { useCorpseContentsStore } from '../../stores/useCorpseContentsStore';
import { useMountCargoActions } from '../../hooks/useMountCargoActions';
import { useRoomLootCandidates } from '../../hooks/useRoomLootCandidates';
import { useAutoLootValuables } from '../../hooks/useAutoLootValuables';
import { useUI } from '../../context/GameContext';
import { useCombatStore } from '../../stores/useCombatStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { CommandTargetSuggestion } from '../../objects/targetSuggestionTypes';
import type { GmcpOccupant } from '../../types';
import './RoomLootQueue.css';
interface RoomLootQueueProps {
    isMobile: boolean;
    executeCommand: (command: string, silent?: boolean, isSystem?: boolean, isHistorical?: boolean, fromDrawer?: boolean) => void;
    roomNpcs: GmcpOccupant[];
    triggerHaptic?: (duration: number) => void;
    parser: {
        setPendingFlags: (silent: boolean, fromDrawer: boolean, command?: string) => void;
    };
}
interface LootTarget {
    id: string;
    label: string;
    commandTarget: string;
    containerId: string;
    queuedCorpseId?: string;
}
const SEEK_RIVENDELL_ROOM_IDS = new Set(['7492', '7491', '7136', '7488', '6978', '6977', '6972', '7711490', '10085070', '5590844', '11348499', '7571803']);
// --- Logic Section ---
export const RoomLootQueue: React.FC<RoomLootQueueProps> = ({
    isMobile, executeCommand, roomNpcs, parser, triggerHaptic
}) => {
    const mapper = useMapper();
    const scavengeSlot = useScavengeLootSlotStore(state => state.slot);
    const subrace = useVitalsStore(state => state.characterInfo.subrace);
    const setIsShopOpen = useUIStore(state => state.setIsShopOpen);
    const activeRoom = useActiveRoom();
    const roomNum = activeRoom.roomNum;
    const roomMapId = activeRoom.mapId;
    const roomItems = activeRoom.items;
    const isTargetSpectateView = useModeStore(state => state.isSpectating && state.activeView === 'target');
    const corpses = useKillPromptStore(state => state.corpses);
    const retainRoom = useKillPromptStore(state => state.retainRoom);
    const corpseContents = useCorpseContentsStore(state => state.contents);
    const autoLootValuables = useSettingsStore(state => state.autoLootValuables);
    const hasMobileDeck = useSettingsStore(state => state.retroMobileTerminalDeck) && isMobile;
    const [retroFooterSlot, setRetroFooterSlot] = React.useState<HTMLElement | null>(null);
    React.useEffect(() => {
        if (typeof document === 'undefined') { setRetroFooterSlot(null); return; }
        let slot = document.getElementById('desktop-room-actions-slot');
        setRetroFooterSlot(slot);
        const observer = new MutationObserver(() => {
            if (slot?.isConnected) return;
            const next = document.getElementById('desktop-room-actions-slot');
            if (next === slot) return;
            slot = next;
            setRetroFooterSlot(next);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, []);
    const engagedOpponents = useCombatStore(state => state.engagedOpponents);
    const opponentId = useCombatStore(state => state.opponentId);
    const opponentName = useCombatStore(state => state.opponentName);
    const requestContents = useCorpseContentsStore(state => state.requestContents);
    const clearContents = useCorpseContentsStore(state => state.clearContents);
    const { displayInventoryLines } = useUI();
    const { isBusy: cargoBusy, status: cargoStatus, lootValuables, lootAllValuables, transferLootToMount, sellMountLoot } = useMountCargoActions({ executeCommand, inventoryLines: displayInventoryLines });
    const shopLabel = React.useMemo(() => {
        const rawId = String(mapper.currentRoomId || '').replace(/^m_/, '');
        return getShopRoomLabel(mapper.currentRoomId, mapper.rooms, mapper.preloadedCoordsRef.current?.[rawId]);
    }, [mapper.currentRoomId, mapper.rooms, mapper.preloadedCoordsRef, mapper.renderVersion]);
    const seekRoomId = String(mapper.currentRoomId || '').trim().replace(/^(m_|r_)/, '');
    const seekRoom = mapper.rooms[mapper.currentRoomId || ''] || mapper.rooms[`m_${seekRoomId}`] || mapper.rooms[seekRoomId];
    const seekRoomData = mapper.preloadedCoordsRef.current?.[seekRoomId] as readonly unknown[] | undefined;
    const seekRoomIdentifiers = [
        seekRoomId,
        String(roomNum ?? '').trim(),
        String(roomMapId ?? '').trim(),
        String(seekRoom?.gmcpId ?? '').trim(),
        String(seekRoomData?.[6] ?? '').trim()
    ];
    const shouldShowSeekRivendell = seekRoomIdentifiers.some(id => SEEK_RIVENDELL_ROOM_IDS.has(id));
    const roomFlags = React.useMemo(() => {
        const rawId = String(mapper.currentRoomId || '').replace(/^m_/, '');
        const room = mapper.rooms[mapper.currentRoomId || ''] || mapper.rooms[`m_${rawId}`] || mapper.rooms[rawId];
        const preloaded = mapper.preloadedCoordsRef.current?.[rawId] as readonly unknown[] | undefined;
        return [
            ...(Array.isArray(preloaded?.[7]) ? preloaded[7] as string[] : []),
            ...(Array.isArray(preloaded?.[8]) ? preloaded[8] as string[] : []),
            ...(room?.mobFlags || []),
            ...(room?.loadFlags || [])
        ].map(flag => String(flag).toUpperCase());
    }, [mapper.currentRoomId, mapper.preloadedCoordsRef, mapper.renderVersion, mapper.rooms]);
    const hasRentService = roomFlags.includes('RENT');
    const hasGuildService = roomFlags.includes('GUILD') || Boolean(getGuildClassFromFlags(roomFlags)) || hasRoamingGuildmaster(roomNpcs, subrace);
    const [isOpen, setIsOpen] = React.useState(false);
    React.useEffect(() => { if (scavengeSlot) setIsOpen(false); }, [scavengeSlot]);
    const lootTriggerRef = React.useRef<HTMLButtonElement | null>(null);
    const [mobilePanelPosition, setMobilePanelPosition] = React.useState({ top: 0, right: 8 });
    const [retroPopoverPos, setRetroPopoverPos] = React.useState({ bottom: 72, right: 16 });
    const dismissedGroundLootIds = React.useMemo<ReadonlySet<string>>(() => new Set(), []);
    const [recipientTarget, setRecipientTarget] = React.useState('mount');
    const giveLootToMount = useScavengeLootSlotStore(state => state.toMount);
    const setGiveLootToMount = useScavengeLootSlotStore(state => state.setToMount);
    const detectedMountSuggestions = React.useMemo(
        () => getMountTargetSuggestions(roomNpcs).filter(suggestion => suggestion.value !== 'mount'),
        [roomNpcs]
    );
    const mountSuggestions = [
        { key: 'fallback-mount', label: 'My mount', value: 'mount', meta: 'mount' },
        ...detectedMountSuggestions
    ];
    const selectedRecipientTarget = mountSuggestions.some(suggestion => suggestion.value === recipientTarget)
        ? recipientTarget
        : mountSuggestions[0]?.value || recipientTarget;
    const detectedRoomCorpses = React.useMemo(() => getRoomCorpseTargetSuggestions(roomItems)
        .map((corpse: CommandTargetSuggestion): LootTarget => ({
            id: `room:${corpse.objectId || corpse.key}`,
            label: corpse.label,
            commandTarget: corpse.value,
            containerId: corpse.objectId || corpse.key
        })), [roomItems]);
    const roomCorpses = React.useMemo(() => {
        const unmatchedRoomCorpses = [...detectedRoomCorpses];
        const matchedQueueIds = new Set<string>();
        const queued = isTargetSpectateView ? [] : corpses.filter(corpse => corpse.roomNum === roomNum);
        const combined = detectedRoomCorpses.map(roomCorpse => {
            const normalizedLabel = normalizeCorpseLabel(roomCorpse.label);
            const matched = queued.find(corpse => !matchedQueueIds.has(corpse.id) &&
                (normalizedLabel.includes(normalizeCorpseLabel(corpse.name)) ||
                    normalizeCorpseLabel(corpse.name).includes(normalizedLabel)));
            if (matched) matchedQueueIds.add(matched.id);
            return matched ? { ...roomCorpse, queuedCorpseId: matched.id } : roomCorpse;
        });
        const targetCounts = new Map<string, number>();
        combined.forEach(corpse => {
            const baseTarget = corpse.commandTarget.replace(/^\d+\./, '');
            targetCounts.set(baseTarget, (targetCounts.get(baseTarget) || 0) + 1);
        });
        queued.forEach(corpse => {
            if (!matchedQueueIds.has(corpse.id)) {
                const baseTarget = getCorpseCommandKeyword(corpse.name);
                const ordinal = (targetCounts.get(baseTarget) || 0) + 1;
                targetCounts.set(baseTarget, ordinal);
                combined.push({
                    id: `queued:${corpse.id}`,
                    label: corpse.name,
                    commandTarget: ordinal > 1 ? `${ordinal}.${baseTarget}` : baseTarget,
                    containerId: corpse.id,
                    queuedCorpseId: corpse.id
                });
            }
        });
        return combined.length ? combined : unmatchedRoomCorpses;
    }, [corpses, detectedRoomCorpses, isTargetSpectateView, roomNum]);
    const groundLootItems = useRoomLootCandidates(roomItems, dismissedGroundLootIds);
    const lootSourceCount = roomCorpses.length + groundLootItems.length;

    React.useEffect(() => {
        if (!isTargetSpectateView) retainRoom(roomNum);
        setIsOpen(false);
        clearContents();
    }, [clearContents, isTargetSpectateView, roomNum, retainRoom]);

    const updateMobilePanelPosition = () => {
        const rect = lootTriggerRef.current?.getBoundingClientRect();
        if (!rect) return;
        setMobilePanelPosition({
            top: rect.bottom + 8,
            right: Math.max(8, window.innerWidth - rect.right)
        });
    };

    const openQueue = () => {
        if (isOpen) { setIsOpen(false); return; }
        const rect = lootTriggerRef.current?.getBoundingClientRect();
        if (rect) {
            setRetroPopoverPos({
                bottom: Math.max(8, window.innerHeight - rect.top + 8),
                right: Math.max(8, window.innerWidth - rect.right)
            });
        }
        updateMobilePanelPosition();
        setIsOpen(true);
    };

    React.useEffect(() => {
        if (!isMobile || !isOpen) return;
        window.addEventListener('resize', updateMobilePanelPosition);
        return () => window.removeEventListener('resize', updateMobilePanelPosition);
    }, [isMobile, isOpen]);

    const examineCorpse = (corpse: LootTarget) => {
        const command = `examine ${corpse.commandTarget}`;
        requestContents(corpse.containerId, corpse.commandTarget);
        parser.setPendingFlags(true, true, command);
        executeCommand(command, true, true, false, true);
    };

    const corpseLoot = useCorpseLootActions({ executeCommand, examineCorpse, roomNum });
    const lootCorpse = (corpse: LootTarget) => corpseLoot.execute(corpse, `get all ${corpse.commandTarget}`);

    React.useEffect(() => {
        const loot = (mode: 'all' | 'valuables' | 'butcher', target?: string) => {
            if (mode === 'butcher') { executeCommand(`butcher ${target || 'corpse'}`); return; }
            const selected = target ? roomCorpses.filter(corpse => corpse.commandTarget === target || corpse.containerId === target) : roomCorpses;
            if (target && !selected.length) return;
            if (mode === 'all' && !giveLootToMount) {
                executeCommand(`get all ${target || 'all.corpse'}`);
            } else {
                lootAllValuables(selected, giveLootToMount ? selectedRecipientTarget : null, mode === 'all');
            }
        };
        useScavengeLootSlotStore.getState().setActions(loot, sellMountLoot);
        return () => useScavengeLootSlotStore.getState().setActions(null, null);
    }, [roomCorpses, giveLootToMount, selectedRecipientTarget, executeCommand, lootAllValuables, sellMountLoot]);

    useAutoLootValuables({ enabled: autoLootValuables, roomId: roomNum,
        combatIsActive: engagedOpponents.length > 0 || opponentId !== null || opponentName !== null,
        isBusy: cargoBusy, hasMount: mountSuggestions.length > 0, corpses: roomCorpses,
        mountTarget: selectedRecipientTarget, lootValuables });

    if (!scavengeSlot && (!lootSourceCount || hasMobileDeck) && !shopLabel && (!hasRentService || hasMobileDeck) && !hasGuildService && !shouldShowSeekRivendell) return null;

    const openShop = () => {
        setIsShopOpen(true);
        const commandPanel = useCommandPanelStore.getState();
        useGearPanelStore.getState().setIsOpen(false);
        if (isMobile) commandPanel.setIsMobileGuideOpen(true);
        else commandPanel.setIsOpen(true);
        commandPanel.requestShopOpen();
        commandPanel.requestTargetSection('shop');
        triggerHaptic?.(10);
    };
    const openSkillsPanel = () => {
        const commandPanel = useCommandPanelStore.getState();
        useGearPanelStore.getState().setIsOpen(false);
        if (isMobile) commandPanel.setIsMobileGuideOpen(true);
        else commandPanel.setIsOpen(true);
        commandPanel.requestPracticeOpen();
        commandPanel.requestTargetSection('practice');
        triggerHaptic?.(10);
    };
    const renderLootPanel = (embedded = false) => <RoomLootPanel isMobile={isMobile} embedded={embedded} status={embedded ? cargoStatus || corpseLoot.status : undefined} roomCorpses={roomCorpses} cargoBusy={cargoBusy || corpseLoot.isBusy}
        lootCorpse={lootCorpse} corpseContents={corpseContents}
        examineCorpse={examineCorpse} executeCommand={command => executeCommand(command)} groundLootItems={embedded ? [] : groundLootItems}
        executeCorpseCommand={corpseLoot.execute} giveLootToMount={giveLootToMount} setGiveLootToMount={setGiveLootToMount}
        recipientTarget={selectedRecipientTarget} setRecipientTarget={setRecipientTarget} mounts={detectedMountSuggestions}
        transferLootToMount={transferLootToMount}
        lootAllValuables={() => lootAllValuables(roomCorpses, giveLootToMount ? selectedRecipientTarget : null)} onClose={() => setIsOpen(false)} />;

    const lootPanel = renderLootPanel();
    const dockedInFooter = Boolean(retroFooterSlot);
    const rootContent = (
        <div className={`room-loot-root${isMobile ? ' is-mobile' : ''}${dockedInFooter ? ' is-retro-footer' : ''}`}>
            {shopLabel && <button className="room-shop-trigger" type="button" onClick={event => {
                event.stopPropagation();
                openShop();
            }}
                aria-label={`Open ${shopLabel.toLowerCase()}`}>
                <Store size={14} /><span>{shopLabel}</span>
            </button>}
            {shopLabel && (isMobile || !dockedInFooter) && <button className="room-shop-trigger" type="button" disabled={cargoBusy}
                onClick={() => sellMountLoot()} aria-label="Sell mount loot">
                <Store size={14} /><span>{cargoBusy ? 'Selling…' : 'Sell mount loot'}</span>
            </button>}
            {(cargoStatus || corpseLoot.status) && <span className="room-loot-status" role="status">{cargoStatus || corpseLoot.status}</span>}
            {shouldShowSeekRivendell && <button className="room-context-trigger is-seek" type="button" onClick={() => {
                executeCommand('seek rivendell');
                triggerHaptic?.(10);
            }} aria-label="Seek Rivendell">
                <Compass size={14} /><span>Seek</span>
            </button>}
            {hasRentService && !hasMobileDeck && <button className="room-context-trigger is-offer" type="button"
                onClick={() => { executeCommand('offer'); triggerHaptic?.(10); }}
                aria-label="Offer">
                <Coins size={14} /><span>Offer</span>
            </button>}
            {hasRentService && !hasMobileDeck && <button className="room-context-trigger is-rent" type="button"
                onClick={() => { executeCommand('rent'); triggerHaptic?.(10); }}
                aria-label="Rent a room here">
                <BedDouble size={14} /><span>Rent</span>
            </button>}
            {hasGuildService && <button className="room-context-trigger is-guild" type="button"
                onClick={openSkillsPanel}
                aria-label="Open practice panel at this guild">
                <span>Practice</span>
            </button>}
            {lootSourceCount > 0 && !hasMobileDeck && <div className="room-loot-trigger-wrap">
                <button ref={lootTriggerRef} className="room-loot-trigger" type="button" onClick={openQueue}
                    aria-expanded={isOpen} aria-haspopup="dialog"
                    aria-label={`Open loot list, ${lootSourceCount} available loot sources`}>
                    <span>Loot</span><span className="room-loot-count">{lootSourceCount}</span>
                </button>
                {!isMobile && !dockedInFooter && isOpen && <div className="room-loot-desktop-popover">{lootPanel}</div>}
            </div>}
            {dockedInFooter && isOpen && createPortal(
                <div className="room-loot-desktop-popover is-retro-fixed" style={{ bottom: retroPopoverPos.bottom, right: retroPopoverPos.right }}>
                    {lootPanel}
                </div>,
                document.querySelector<HTMLElement>('.app-container') || document.body
            )}

            {isMobile && isOpen && createPortal(
                <div className="room-loot-overlay is-mobile" style={{
                    '--room-loot-panel-top': `${mobilePanelPosition.top}px`,
                    '--room-loot-panel-right': `${mobilePanelPosition.right}px`
                } as React.CSSProperties}>
                    {lootPanel}
                </div>,
                document.body
            )}
        </div>
    );
    return <>
        {dockedInFooter && retroFooterSlot ? createPortal(rootContent, retroFooterSlot) : rootContent}
        {scavengeSlot && createPortal(renderLootPanel(true), scavengeSlot)}
    </>;
};

const normalizeCorpseLabel = (label: string): string => label.toLowerCase().replace(/^(?:the\s+)?(?:corpse|body)(?:\s+of)?\s+/, '').replace(/^(?:a|an|the)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
