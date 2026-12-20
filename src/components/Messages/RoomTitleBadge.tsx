/** @file RoomTitleBadge.tsx — Shared room name and zone heading for normal and sticky log entries. */
import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Message } from '../../types';
import { useRoomStore } from '../../stores/useRoomStore';
import { formatZoneDisplayName } from '../../utils/zoneName';
import { sanitizeMumeHtml } from '../../utils/securityUtils';
import { useGame } from '../../context/GameContext';
import { useMapper } from '../../context/MapperContext';
import { useMessageStore } from '../../stores/useMessageStore';
import { useInputStore } from '../../stores/useInputStore';
import { findRoomShopkeeper } from '../../utils/shopkeeperUtils';
import { getShopRoomLabel } from '../../utils/shopRoomUtils';
import { getGuildClassFromFlags } from '../../utils/practiceClassCatalog';
import { EntityCapability } from '../../types';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { toThemeLinkedColor } from '../../utils/themeLinkedColors';
import { getMapSeason, getMapTerrainFeatureColor, getMapTerrainTitleColor } from '../../utils/mapTerrainTitleColor';
import { getTerrainLabel } from '../HUD/customPromptHelpers';

export function RoomTitleBadge({ msg, roomColor, hasRoomDetails = false, showRoomDetailsToggle = false,
    isDescriptionCollapsed = false, onToggleRoomDescription }: {
    msg: Message; roomColor?: string; hasRoomDetails?: boolean; showRoomDetailsToggle?: boolean;
    isDescriptionCollapsed?: boolean; onToggleRoomDescription?: () => void;
}) {
    const theme = useSettingsStore(state => state.theme);
    const matchMap = useSettingsStore(state => state.roomNameMatchesMap);
    const tileset = useSettingsStore(state => state.mapTileset);
    const brightness = useSettingsStore(state => state.mapBrightness);
    const seasonal = useSettingsStore(state => state.seasonalMapTiles);
    const game = useGame();
    const mapper = useMapper();
    const latestHeadingId = useMessageStore(state => state.latestUserRoomHeading?.id);
    const terrain = msg.terrain || (msg.id === latestHeadingId ? game.currentTerrain : null);
    const season = getMapSeason(game.gameTime?.month, game.gameTime?.season, seasonal);
    const resolvedRoomColor = toThemeLinkedColor(matchMap ? getMapTerrainTitleColor(terrain, tileset, season, brightness) ?? undefined : undefined, theme)
        || toThemeLinkedColor(roomColor, theme)
        || '#22c55e';
    const featureAccentColor = matchMap
        ? toThemeLinkedColor(getMapTerrainFeatureColor(terrain, tileset, season, brightness) ?? undefined, theme)
        : undefined;
    const hasTerrainUnderline = matchMap && Boolean(terrain);
    const roomId = String(mapper.currentRoomId || '').replace(/^m_/, '');
    const room = mapper.rooms[mapper.currentRoomId || ''] || mapper.rooms[`m_${roomId}`] || mapper.rooms[roomId];
    const preloaded = mapper.preloadedCoordsRef.current?.[roomId];
    const flags = [...(room?.mobFlags || []), ...(room?.loadFlags || []), ...(preloaded?.[7] || []), ...(preloaded?.[8] || [])];
    const shop = Boolean(findRoomShopkeeper(game.roomNpcs, game.entities || {}) || getShopRoomLabel(mapper.currentRoomId, mapper.rooms, preloaded));
    const guild = Boolean(getGuildClassFromFlags(flags) || flags.some(flag => String(flag).toUpperCase() === 'GUILD') || (game.roomNpcs || []).some(npc => game.entities?.[`roomchars:${npc.id}`]?.capabilities.includes(EntityCapability.Guildmaster) || /guild\s?master|trainer/i.test(npc.name || '')));
    const showServices = msg.id === latestHeadingId && !game.isSpectateMode && game.gameState === 'playing';
    const content = msg.html;
    const rawZone = msg.isXmlRoomName
        ? (msg.roomZone || useRoomStore.getState().roomZone)?.trim()
        : undefined;
    const details = [getTerrainLabel(terrain), rawZone ? formatZoneDisplayName(rawZone) : ''].filter(Boolean).join(', ');
    const formatted = details ? `(${details})` : null;
    const rawTitleHtml = sanitizeMumeHtml(content.split(/<div class="room-desc-line">/i, 1)[0]);
    const titleHtml = rawZone
        ? rawTitleHtml.replace(
            new RegExp(
                `\\s*\\((?:${rawZone.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|${formatZoneDisplayName(rawZone).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\)\\s*((?:<\\/span>\\s*)*)$`,
                'i'
            ),
            '$1'
        )
        : rawTitleHtml;
    return (
        <span className="room-title-badge">
            <span className={`room-name-inline${hasTerrainUnderline ? ' has-terrain-feature-accent' : ''}`} data-inline-category="cat-room" data-id={`room:${(msg.textOnly || msg.textRaw || '').toLowerCase()}`}
                style={{
                    '--glow-color': resolvedRoomColor,
                    ...(featureAccentColor ? { '--terrain-feature-accent': featureAccentColor } : {}),
                } as React.CSSProperties}
                dangerouslySetInnerHTML={{ __html: titleHtml }} />
            {formatted && <span className="room-zone-name">{formatted}</span>}
            {showServices && shop && <button type="button" className="room-title-service" onClick={event => {
                event.stopPropagation();
                useInputStore.getState().setInput('list ');
                document.querySelector<HTMLInputElement>('.input-field')?.focus();
            }}>List</button>}
            {showServices && guild && <button type="button" className="room-title-service" onClick={event => { event.stopPropagation(); game.executeCommand('practice'); }}>Practice</button>}
            {hasRoomDetails && showRoomDetailsToggle && (
                <button
                    type="button"
                    className={`room-desc-toggle${isDescriptionCollapsed ? ' is-collapsed' : ''}`}
                    aria-expanded={!isDescriptionCollapsed}
                    aria-label={isDescriptionCollapsed ? 'Show full room details' : 'Collapse room details'}
                    title={isDescriptionCollapsed ? 'Show full room details' : 'Collapse room details'}
                    onMouseDown={e => e.stopPropagation()}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={e => {
                        e.stopPropagation();
                        onToggleRoomDescription?.();
                    }}
                >
                    {isDescriptionCollapsed
                        ? <ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />
                        : <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />}
                </button>
            )}
        </span>
    );
}
