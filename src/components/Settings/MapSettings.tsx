/**
 * @file MapSettings.tsx
 * @description Settings-panel controls for map display, conditional seasonal tiles, persistence, and map data actions.
 */

import React from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { useGame, useLogActions, useUI } from '../../context/GameContext';
import { useMapper } from '../../context/useMapper';
import { useMapperExportImport } from '../Mapper/hooks/useMapperExportImport';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { SegmentedControl, SettingsAccordion, SettingsCard, ToggleRow } from './SettingHelpers';

// --- Props ---

interface MapSettingsProps {
    expandedSection?: string | null;
}

// --- Component ---

const MapSettings: React.FC<MapSettingsProps> = ({ expandedSection }) => {
    const { characterName } = useGame();
    const { addMessage } = useLogActions();
    const { ui, setUI } = useUI();
    const mapper = useMapper();
    const {
        showMapSwipeDirectionLetters,
        setShowMapSwipeDirectionLetters,
        mapBrightness,
        setMapBrightness,
        mapTileset,
        setMapTileset,
        seasonalMapTiles,
        setSeasonalMapTiles,
    } = useSettingsStore();
    const {
        rooms, setRooms, markers, setMarkers, allowPersistence, setAllowPersistence,
        unveilMap, setUnveilMap, handleClearMap,
    } = mapper;

    const { handleExportMap, handleImportMap, handleImportMMapper } = useMapperExportImport(
        rooms,
        setRooms,
        markers,
        setMarkers,
        characterName,
        addMessage,
        mapper
    );

    return (
        <div className="settings-section">
            <SettingsCard title="Map Display" subtitle="Control map brightness, tileset style, editing mode, and visibility.">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', paddingBottom: '10px' }}>
                    <div>
                        <label className="setting-label" htmlFor="map-brightness" style={{ margin: 0 }}>Map Brightness</label>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Adjust the overall map brightness.</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: '180px' }}>
                        <input
                            id="map-brightness"
                            aria-label="Map brightness"
                            type="range"
                            min={50}
                            max={100}
                            step={1}
                            value={mapBrightness}
                            onChange={event => setMapBrightness(Number(event.target.value))}
                            style={{ width: '100%', accentColor: 'var(--accent)' }}
                        />
                        <span style={{ minWidth: '42px', textAlign: 'right', color: 'var(--text-primary)', fontSize: '0.75rem' }}>{mapBrightness}%</span>
                    </div>
                </div>

                <SegmentedControl<'classic' | 'retro'>
                    label="Map Tileset"
                    ariaLabel="Map tileset"
                    description="Switch between classic MMapper art and simplified retro faceted tiles."
                    value={mapTileset}
                    options={[
                        { value: 'classic', label: 'Classic' },
                        { value: 'retro', label: 'Retro Faceted' },
                    ]}
                    onChange={setMapTileset}
                />

                {mapTileset === 'retro' && (
                    <ToggleRow
                        label="Seasonal Map Tiles"
                        description="Shift retro terrain colors with MUME’s in-game season."
                        value={seasonalMapTiles}
                        onToggle={() => setSeasonalMapTiles(!seasonalMapTiles)}
                    />
                )}

                <SegmentedControl<'play' | 'edit'>
                    label="Map Mode"
                    ariaLabel="Map mode"
                    description="Play: follow the preloaded map. Edit: drag rooms and map new areas."
                    value={ui.mapMode || 'play'}
                    options={[
                        { value: 'play', label: 'Play' },
                        { value: 'edit', label: 'Edit' },
                    ]}
                    onChange={mode => setUI(prev => ({ ...prev, mapMode: mode }))}
                />

                <ToggleRow
                    label="Reveal All Rooms"
                    description="Show unexplored rooms on the mapper."
                    value={unveilMap}
                    onToggle={() => setUnveilMap(!unveilMap)}
                />
            </SettingsCard>

            <SettingsAccordion
                id="map-controls"
                title="Controls & Persistence"
                subtitle="Swipe direction labels and local map edit saving."
                forceOpen={expandedSection === 'map-controls'}
            >
                <div style={{ paddingTop: '12px' }}>
                    <ToggleRow
                        first
                        label="Show Swipe Direction Letters"
                        description="Show command letters around map buttons for each swipe direction."
                        value={showMapSwipeDirectionLetters}
                        onToggle={() => setShowMapSwipeDirectionLetters(!showMapSwipeDirectionLetters)}
                    />
                    <ToggleRow
                        label="Session Saving"
                        description="Persist mapper edits locally between sessions."
                        value={allowPersistence}
                        onToggle={() => setAllowPersistence(!allowPersistence)}
                    />
                </div>
            </SettingsAccordion>

            <SettingsAccordion
                id="map-data"
                title="Map Data"
                subtitle="Export, import JSON/MM2 maps, or clear local map data."
                forceOpen={expandedSection === 'map-data'}
            >
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '12px' }}>
                    <button type="button" className="btn-secondary" style={{ marginTop: 0, width: 'auto' }} onClick={handleExportMap}>
                        <Download size={16} /> Export
                    </button>
                    <label className="btn-secondary" style={{ marginTop: 0, width: 'auto' }}>
                        <Upload size={16} /> Import
                        <input type="file" onChange={handleImportMap} style={{ display: 'none' }} accept=".json" />
                    </label>
                    <label className="btn-secondary" style={{ marginTop: 0, width: 'auto' }}>
                        <Upload size={16} /> Import MM2
                        <input type="file" onChange={handleImportMMapper} style={{ display: 'none' }} accept=".mm2" />
                    </label>
                    <button
                        type="button"
                        className="btn-secondary"
                        style={{ marginTop: 0, width: 'auto', color: '#f87171', borderColor: 'rgba(248, 113, 113, 0.45)' }}
                        onClick={() => handleClearMap()}
                    >
                        <Trash2 size={16} /> Clear
                    </button>
                </div>
            </SettingsAccordion>
        </div>
    );
};

export default MapSettings;
