// @vitest-environment jsdom
/**
 * @file MapSettings.test.tsx
 * @description Unit tests for MapSettings toggles, conditional seasonal tiles, and collapsible sections.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import MapSettings from './MapSettings';
import { useSettingsStore } from '../../stores/useSettingsStore';

// --- Mocks ---

vi.mock('../../context/GameContext', () => ({
    useGame: () => ({ characterName: 'Tester' }),
    useLogActions: () => ({ addMessage: vi.fn() }),
    useUI: () => ({ ui: {}, setUI: vi.fn() }),
}));

vi.mock('../../context/useMapper', () => ({
    useMapper: () => ({
        rooms: {},
        markers: [],
        allowPersistence: true,
        setAllowPersistence: vi.fn(),
        unveilMap: false,
        setUnveilMap: vi.fn(),
        handleClearMap: vi.fn(),
    }),
}));

vi.mock('../Mapper/hooks/useMapperExportImport', () => ({
    useMapperExportImport: () => ({
        handleExportMap: vi.fn(),
        handleImportMap: vi.fn(),
        handleImportMMapper: vi.fn(),
    }),
}));

// --- Tests ---

describe('MapSettings Component', () => {
    beforeEach(() => {
        useSettingsStore.setState({
            showMapSwipeDirectionLetters: false,
            mapTileset: 'classic',
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('renders Show Swipe Direction Letters inside Controls & Persistence accordion', () => {
        render(<MapSettings />);
        expect(screen.queryByRole('switch', { name: 'Show Swipe Direction Letters' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /Controls & Persistence/i }));
        const toggle = screen.getByRole('switch', { name: 'Show Swipe Direction Letters' });
        expect(toggle).toBeTruthy();
        expect(toggle.getAttribute('aria-checked')).toBe('false');

        fireEvent.click(toggle);
        expect(useSettingsStore.getState().showMapSwipeDirectionLetters).toBe(true);
        expect(toggle.getAttribute('aria-checked')).toBe('true');
    });

    it('shows Seasonal Map Tiles only when Retro Faceted tileset is selected', () => {
        render(<MapSettings />);
        expect(screen.queryByRole('switch', { name: 'Seasonal Map Tiles' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Retro Faceted' }));
        expect(useSettingsStore.getState().mapTileset).toBe('retro');
        expect(screen.getByRole('switch', { name: 'Seasonal Map Tiles' })).toBeTruthy();
    });

    it('keeps immersion background and debug echoes out of Map settings', () => {
        render(<MapSettings />);
        expect(screen.queryByRole('switch', { name: 'Show Background Image' })).toBeNull();
        expect(screen.queryByText('Immersion Background Viewpoint')).toBeNull();
        expect(screen.queryByText('Debug Messages')).toBeNull();
    });
});
