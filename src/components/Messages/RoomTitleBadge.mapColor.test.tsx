// @vitest-environment jsdom
/** @file RoomTitleBadge.mapColor.test.tsx — Room headings follow their own saved map terrain. */
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RoomTitleBadge } from './RoomTitleBadge';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { Message } from '../../types';

// --- Logic Section ---
vi.mock('../../context/GameContext', () => ({ useGame: () => ({ gameState: 'playing', currentTerrain: 'Forest', gameTime: null, roomNpcs: [], entities: {} }) }));
vi.mock('../../context/MapperContext', () => ({ useMapper: () => ({ currentRoomId: null, rooms: {}, preloadedCoordsRef: { current: {} } }) }));
afterEach(() => { cleanup(); useSettingsStore.setState({ roomNameMatchesMap: false }); });
it('switches existing headings between their saved terrain and the chosen room color', () => {
    useSettingsStore.setState({ roomNameMatchesMap: false, theme: 'dark', mapTileset: 'classic', mapBrightness: 100 });
    const msg = { id: 'historical', html: 'Lake', textRaw: 'Lake', type: 'room-name', timestamp: 0, terrain: 'Water' } as Message;
    const view = render(<RoomTitleBadge msg={msg} roomColor="#abcd12" />);
    const heading = view.container.querySelector<HTMLElement>('.room-name-inline')!;
    expect(heading.style.getPropertyValue('--glow-color')).toBe('#abcd12');
    useSettingsStore.setState({ roomNameMatchesMap: true });
    view.rerender(<RoomTitleBadge msg={msg} roomColor="#abcd12" />);
    expect(heading.style.getPropertyValue('--glow-color')).toBe('#6eb2ed');
    useSettingsStore.setState({ roomNameMatchesMap: false });
    view.rerender(<RoomTitleBadge msg={msg} roomColor="#abcd12" />);
    expect(heading.style.getPropertyValue('--glow-color')).toBe('#abcd12');
});

it('shows saved terrain and formatted zone beside the room name', () => {
    const msg = { id: 'old', html: 'Lake', textRaw: 'Lake', type: 'room-name', timestamp: 0,
        terrain: 'Water', isXmlRoomName: true, roomZone: 'Lorien Surroundings' } as Message;
    const view = render(<RoomTitleBadge msg={msg} />);
    expect(view.container.textContent).toContain('Lake(Water, The Lorien Surroundings)');
});
