/** @file useRoomSeekRivendell.ts — Detects map rooms where `seek rivendell` is available. */
import { useMapper } from '../context/useMapper';
import { useRoomStore } from '../stores/useRoomStore';

// --- Seek Rivendell Room IDs ---
const SEEK_RIVENDELL_ROOM_IDS = new Set(['7491', '7136', '7490', '6978', '6976', '6979', '7711490', '954872']);

export const useRoomSeekRivendell = (): boolean => {
    const mapper = useMapper();
    const roomNum = useRoomStore(s => s.roomNum);
    const seekRoomId = String(mapper.currentRoomId || '').replace(/^(m_|r_)/, '');
    const seekRoom = mapper.rooms[mapper.currentRoomId || ''] || mapper.rooms[`m_${seekRoomId}`] || mapper.rooms[seekRoomId];
    const seekRoomData = mapper.preloadedCoordsRef.current?.[seekRoomId] as readonly unknown[] | undefined;
    const identifiers = [
        seekRoomId,
        String(roomNum ?? '').trim(),
        String(seekRoom?.gmcpId ?? '').trim(),
        String(seekRoomData?.[6] ?? '').trim(),
    ];
    return identifiers.some(id => SEEK_RIVENDELL_ROOM_IDS.has(id));
};
