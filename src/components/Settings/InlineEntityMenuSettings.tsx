/**
 * @file InlineEntityMenuSettings.tsx
 * @description Configure per-category inline traits and custom trait rules.
 */

import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { EntityKind } from '../../types';
import { SettingsCard } from './SettingHelpers';
import CategoryTraitCards from './CategoryTraitCards';
import TraitSettings from './TraitSettings';

// --- Category Definitions ---

const CATEGORIES: ReadonlyArray<{ id: string; label: string; kind: EntityKind }> = [
    { id: 'cat-ally', label: 'Ally (Room)', kind: 'player' },
    { id: 'cat-ally-remote', label: 'Ally (Who)', kind: 'player' },
    { id: 'cat-enemy', label: 'Enemy', kind: 'player' },
    { id: 'cat-neutral', label: 'Neutral', kind: 'player' },
    { id: 'cat-npc', label: 'NPCs', kind: 'npc' },
    { id: 'cat-mount', label: 'Mounts', kind: 'npc' },
    { id: 'cat-room-object', label: 'Object (Room)', kind: 'object' },
    { id: 'cat-inventory-object', label: 'Object (Carried)', kind: 'object' },
    { id: 'cat-worn-object', label: 'Object (Worn)', kind: 'object' },
    { id: 'cat-container-item', label: 'Object (Container)', kind: 'object' },
    { id: 'cat-exit', label: 'Exits', kind: 'exit' },
    { id: 'cat-room', label: 'Room Names', kind: 'room' },
];

// --- Component ---

export const InlineEntityMenuSettings: React.FC = () => {
    const categoryOverrides = useSettingsStore(s => s.categoryOverrides);
    const setCategoryOverrides = useSettingsStore(s => s.setCategoryOverrides);
    const customTraits = useSettingsStore(s => s.customTraits);
    const setCustomTraits = useSettingsStore(s => s.setCustomTraits);

    return (
        <>
            <SettingsCard
                title="Category Traits"
                subtitle="Assign traits to each inline entity category. Colors live in Game Log & Colors."
            >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '14px' }}>
                    {CATEGORIES.map(cat => (
                        <div key={cat.id}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>{cat.label}</div>
                            <CategoryTraitCards
                                categoryId={cat.id}
                                kind={cat.kind}
                                categoryOverrides={categoryOverrides}
                                setCategoryOverrides={setCategoryOverrides}
                                customTraits={customTraits}
                                setCustomTraits={setCustomTraits}
                            />
                        </div>
                    ))}
                </div>
            </SettingsCard>

            <SettingsCard
                title="Custom Traits"
                subtitle="Traits define which action buttons appear when you tap an inline entity. Keywords control auto-matching."
            >
                <TraitSettings customTraits={customTraits} setCustomTraits={setCustomTraits} />
            </SettingsCard>
        </>
    );
};
