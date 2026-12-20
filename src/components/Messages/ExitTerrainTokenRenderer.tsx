/** @file ExitTerrainTokenRenderer.tsx — Apply destination terrain colors to log exits. */
import React from 'react';
import { useMapper } from '../../context/MapperContext';
import { useGame } from '../../context/GameContext';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useMessageStore } from '../../stores/useMessageStore';
import { useRoomStore } from '../../stores/useRoomStore';
import { useSpectateRoomStore } from '../../stores/spectate/useSpectateRoomStore';
import { getExitTerrainColors } from '../../utils/exitTerrainColors';
import { getMapSeason } from '../../utils/mapTerrainTitleColor';
import { getExitMarkerColors } from '../../utils/exitMarkerColor';
import { coalesceExitDoorMarkers } from '../../utils/coalesceExitDoorMarkers';
import { toThemeLinkedColor } from '../../utils/themeLinkedColors';
import { TokenRenderer, TokenRendererProps } from './TokenRenderer';

// --- Logic Section ---
export function ExitTerrainTokenRenderer({ sourceRoomNum, messageId, ...props }: TokenRendererProps & { sourceRoomNum?: number; messageId: string }) {
    const enabled = useSettingsStore(state => state.exitColorMatchesMap);
    const hasExit = props.tokens?.some(token => token.type === 'entity' && token.metadata?.category === 'cat-exit');
    return enabled && hasExit
        ? <MappedExitTokens {...props} sourceRoomNum={sourceRoomNum} messageId={messageId} />
        : <TokenRenderer {...props} />;
}

const MappedExitTokens = React.memo(({ sourceRoomNum, messageId, ...props }: TokenRendererProps & { sourceRoomNum?: number; messageId: string }) => {
    const mapper = useMapper();
    const { gameTime } = useGame();
    const theme = useSettingsStore(state => state.theme);
    const tileset = useSettingsStore(state => state.mapTileset);
    const brightness = useSettingsStore(state => state.mapBrightness);
    const seasonal = useSettingsStore(state => state.seasonalMapTiles);
    let roomNum = sourceRoomNum;
    if (!roomNum) {
        const logs = useMessageStore.getState();
        const messages = logs.spectate.some(message => message.id === messageId) ? logs.spectate : logs.user;
        const isSpectate = messages === logs.spectate;
        const lineIndex = messages.findIndex(message => message.id === messageId);
        let lastHeadingIndex = messages.length - 1;
        while (lastHeadingIndex >= 0 && !messages[lastHeadingIndex].isRoomName) lastHeadingIndex--;
        const currentRoom = isSpectate ? useSpectateRoomStore.getState().roomNum : useRoomStore.getState().roomNum;
        roomNum = lineIndex >= lastHeadingIndex && lastHeadingIndex >= 0 ? currentRoom : undefined;
    }
    const season = getMapSeason(gameTime?.month, gameTime?.season, seasonal);
    const rawColors = roomNum ? getExitTerrainColors(roomNum, mapper.rooms,
        mapper.preloadedCoordsRef.current, mapper.serverIdIndexRef.current, tileset,
        season, brightness) : undefined;
    const colors = rawColors
        ? Object.fromEntries(Object.entries(rawColors).map(([direction, color]) => [direction, toThemeLinkedColor(color, theme) || color]))
        : undefined;
    return <TokenRenderer {...props} tokens={props.tokens ? coalesceExitDoorMarkers(props.tokens) : props.tokens} exitTerrainColors={colors} exitMarkerColors={getExitMarkerColors(tileset, season, brightness)} />;
});
