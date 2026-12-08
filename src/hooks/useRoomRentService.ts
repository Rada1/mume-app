/** @file useRoomRentService.ts - Detect mapped inns for contextual Rent and Offer commands. */
import { useMemo } from 'react';
import { useMapper } from '../context/useMapper';
import { getMapperRoomFlags } from '../utils/roomWaterUtils';

// --- Room service detection ---
export const useRoomRentService = (): boolean => {
    const mapper = useMapper();
    return useMemo(() => getMapperRoomFlags(mapper.currentRoomId, mapper.rooms,
        mapper.preloadedCoordsRef.current || {}).some(flag => String(flag).toUpperCase() === 'RENT'),
    [mapper.currentRoomId, mapper.rooms, mapper.preloadedCoordsRef, mapper.renderVersion]);
};
