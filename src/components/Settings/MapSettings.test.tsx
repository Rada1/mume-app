// @vitest-environment jsdom
/**
 * @file MapSettings.test.tsx
 * @description Unit tests for MapSettings toggles and controls.
 */

// --- Logic Section ---
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import MapSettings from './MapSettings';
import { useSettingsStore } from '../../stores/useSettingsStore';

vi.mock('../../context/GameContext', () => ({
    useGame: () => ({ characterName: 'Tester' }),
    useLog: () => ({ addMessage: vi.fn() }),
    useUI: () => ({ ui: {}, setUI: vi.fn() })
}));

vi.mock('../../context/useMapper', () => ({
    useMapper: () => ({
        showBackgroundImage: false,
        setShowBackgroundImage: vi.fn(),
        showTerrainTiles: true,
        setShowTerrainTiles: vi.fn(),
        showDebugEchoes: false,
        setShowDebugEchoes: vi.fn(),
        useSessionColors: true,
        setUseSessionColors: vi.fn(),
        rooms: {},
        roomsRef: { current: {} },
        rawWorldBoundsRef: { current: null },
        rawWorldOriginRef: { current: null },
        loadData: vi.fn(),
        currentRoomIdRef: { current: null },
        triggerRender: vi.fn(),
        clearRooms: vi.fn(),
        fetchAndLoadMap: vi.fn()
    })
}));

vi.mock('../Mapper/hooks/useMapperExportImport', () => ({
    useMapperExportImport: () => ({
        handleExport: vi.fn(),
        handleImport: vi.fn()
    })
}));

vi.mock('./MapRegionLabelsSettings', () => ({
    default: () => <div data-testid="map-region-labels-settings" />
}));

// --- Test Section ---
describe('MapSettings Component', () => {
    beforeEach(() => {
        useSettingsStore.setState({ showMapSwipeDirectionLetters: false });
    });

    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('renders the Show Swipe Direction Letters toggle option', () => {
        render(<MapSettings />);

        expect(screen.getByText('Show Swipe Direction Letters')).toBeTruthy();
        expect(screen.getByText(/Show command letters around map buttons for each swipe direction/i)).toBeTruthy();

        const toggle = screen.getByRole('button', { name: 'Show Swipe Direction Letters' });
        expect(toggle).toBeTruthy();
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
    });

    it('toggles showMapSwipeDirectionLetters setting when clicked', () => {
        render(<MapSettings />);

        const toggle = screen.getByRole('button', { name: 'Show Swipe Direction Letters' });
        expect(useSettingsStore.getState().showMapSwipeDirectionLetters).toBe(false);

        fireEvent.click(toggle);
        expect(useSettingsStore.getState().showMapSwipeDirectionLetters).toBe(true);

        fireEvent.click(toggle);
        expect(useSettingsStore.getState().showMapSwipeDirectionLetters).toBe(false);
    });

    it('keeps immersion background controls out of Map settings', () => {
        render(<MapSettings />);

        expect(screen.queryByRole('switch', { name: 'Show Background Image' })).toBeNull();
        expect(screen.queryByRole('switch', { name: 'Background Image Side Panel' })).toBeNull();
        expect(screen.queryByText('Immersion Background Viewpoint')).toBeNull();
    });
});
