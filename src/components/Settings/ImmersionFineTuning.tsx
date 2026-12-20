/**
 * @file ImmersionFineTuning.tsx
 * @description Fine-tuning controls for Immersion Mode lighting, weather, embers, text effects, and backgrounds.
 */

import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { SettingSlider, ToggleRow } from './SettingHelpers';
import ImmersionBackgroundSettings from './ImmersionBackgroundSettings';

// --- Component ---

export const ImmersionFineTuning: React.FC = () => {
    const isEdgeLightingEnabled = useSettingsStore(s => s.isEdgeLightingEnabled);
    const setIsEdgeLightingEnabled = useSettingsStore(s => s.setIsEdgeLightingEnabled);
    const isImmersionWeatherEffectsEnabled = useSettingsStore(s => s.isImmersionWeatherEffectsEnabled);
    const setIsImmersionWeatherEffectsEnabled = useSettingsStore(s => s.setIsImmersionWeatherEffectsEnabled);
    const isTerrainGlowEnabled = useSettingsStore(s => s.isImmersionTerrainGlowEnabled);
    const setIsTerrainGlowEnabled = useSettingsStore(s => s.setIsImmersionTerrainGlowEnabled);
    const isZoneAuraEnabled = useSettingsStore(s => s.isImmersionZoneAuraEnabled);
    const setIsZoneAuraEnabled = useSettingsStore(s => s.setIsImmersionZoneAuraEnabled);
    const isEmbersEnabled = useSettingsStore(s => s.isImmersionEmbersEnabled);
    const setIsEmbersEnabled = useSettingsStore(s => s.setIsImmersionEmbersEnabled);
    const immersionEmberCount = useSettingsStore(s => s.immersionEmberCount);
    const setImmersionEmberCount = useSettingsStore(s => s.setImmersionEmberCount);
    const zoneAuraColorStrength = useSettingsStore(s => s.immersionZoneAuraColorStrength);
    const setZoneAuraColorStrength = useSettingsStore(s => s.setImmersionZoneAuraColorStrength);
    const zoneAuraDarkness = useSettingsStore(s => s.immersionZoneAuraDarkness);
    const setZoneAuraDarkness = useSettingsStore(s => s.setImmersionZoneAuraDarkness);
    const isImmersionTextAnimationsEnabled = useSettingsStore(s => s.isImmersionTextAnimationsEnabled);
    const setIsImmersionTextAnimationsEnabled = useSettingsStore(s => s.setIsImmersionTextAnimationsEnabled);

    return (
        <div style={{ paddingTop: '12px' }}>
            <ToggleRow
                first
                label="Edge Lighting"
                description="Show the zone-colored glow around the client, including in Performance Mode."
                value={isEdgeLightingEnabled}
                onToggle={() => setIsEdgeLightingEnabled(!isEdgeLightingEnabled)}
            />
            <ToggleRow
                label="Weather, Vignettes & Sky"
                description="Show weather, corner lighting, sun and moon, stars, and twilight in immersion mode."
                value={isImmersionWeatherEffectsEnabled}
                onToggle={() => setIsImmersionWeatherEffectsEnabled(!isImmersionWeatherEffectsEnabled)}
            />
            <ToggleRow
                label="Immersion Text Animations"
                description="Animate text effects in the game log, including word waves, spell blooms, and room-arrival motion."
                value={isImmersionTextAnimationsEnabled}
                onToggle={() => setIsImmersionTextAnimationsEnabled(!isImmersionTextAnimationsEnabled)}
            />

            <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-modal)' }}>
                <label className="setting-label" style={{ color: 'var(--text-primary)', fontWeight: 'bold', margin: 0 }}>
                    Ambient Lighting Effects
                </label>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>
                    Turn each background effect on or off independently.
                </div>
                <ToggleRow
                    label="Terrain Glow"
                    description="Show the terrain and lighting color wave; Performance Mode uses a static gradient."
                    value={isTerrainGlowEnabled}
                    onToggle={() => setIsTerrainGlowEnabled(!isTerrainGlowEnabled)}
                />
                <ToggleRow
                    label="Zone Aura"
                    description="Show the zone-colored wash and darkening across the background."
                    value={isZoneAuraEnabled}
                    onToggle={() => setIsZoneAuraEnabled(!isZoneAuraEnabled)}
                />
                {isZoneAuraEnabled && (
                    <div style={{ margin: '4px 0 0 12px', padding: '4px 12px', borderLeft: '2px solid var(--border-modal)' }}>
                        <SettingSlider
                            label="Zone aura color strength"
                            description="Raise it for deeper, more visible zone colors."
                            value={zoneAuraColorStrength}
                            max={0.5}
                            onChange={setZoneAuraColorStrength}
                        />
                        <SettingSlider
                            label="Background darkening"
                            description="Raise it to make the aura’s dark wash stronger."
                            value={zoneAuraDarkness}
                            max={0.85}
                            onChange={setZoneAuraDarkness}
                        />
                    </div>
                )}
                <ToggleRow
                    label="Embers"
                    description="Show floating embers on desktop and mobile outside Performance Mode."
                    value={isEmbersEnabled}
                    onToggle={() => setIsEmbersEnabled(!isEmbersEnabled)}
                />
                {isEmbersEnabled && (
                    <SettingSlider
                        label="Ember count"
                        description="Set the number of floating embers."
                        value={immersionEmberCount}
                        max={60}
                        step={1}
                        displayValue={`${immersionEmberCount}`}
                        onChange={setImmersionEmberCount}
                    />
                )}
            </div>

            <div style={{ marginTop: '16px' }}>
                <ImmersionBackgroundSettings isImmersionMode />
            </div>
        </div>
    );
};
