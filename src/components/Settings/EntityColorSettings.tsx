/**
 * @file EntityColorSettings.tsx
 * @description Color pickers for inline entities, exits, room names, and Retro entity/gear color options.
 */

import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { CategoryOverride, EntityKind } from '../../types';
import { ToggleRow } from './SettingHelpers';
import { InlineCategoryTypography } from './InlineCategoryTypography';
import { getCategoryColorWithOverrides, getInlineGlowColor, getKindForCategory, toCategoryId } from '../../utils/inlineActionModel';
import { fromThemeLinkedColorInput, LinkedColorTheme, toColorInputHex, toThemeLinkedColor } from '../../utils/themeLinkedColors';

// --- Helpers ---

const getCategoryColor = (id: string, configs: CategoryOverride[], fallback: string, theme: LinkedColorTheme): string => {
    const kind = getKindForCategory(id);
    return getCategoryColorWithOverrides(id, configs, fallback, kind ? { [kind]: fallback } : {}, theme);
};

const setCategoryColor = (
    id: string,
    kind: EntityKind,
    color: string,
    setCategoryOverrides: (val: CategoryOverride[] | ((prev: CategoryOverride[]) => CategoryOverride[])) => void,
    theme: LinkedColorTheme
) => {
    const storedColor = fromThemeLinkedColorInput(color, theme);
    setCategoryOverrides(prev => {
        const overrides = Array.isArray(prev) ? prev : [];
        const categoryId = toCategoryId(id) || id;
        const existing = overrides.find(config => (toCategoryId(config.id) || config.id) === categoryId);
        const override: CategoryOverride = { ...(existing || { id: categoryId, kind }), color: storedColor };
        return existing ? overrides.map(config => (config === existing ? override : config)) : [...overrides, override];
    });
};

const ColorSwatchRow: React.FC<{
    label: string;
    hint: string;
    value: string;
    onChange: (hex: string) => void;
    categoryId: string;
    kind: EntityKind;
    overrides: CategoryOverride[];
    setOverrides: (val: CategoryOverride[] | ((prev: CategoryOverride[]) => CategoryOverride[])) => void;
    isExpanded: boolean;
    onToggleExpand: () => void;
}> = ({ label, hint, value, onChange, categoryId, kind, overrides, setOverrides, isExpanded, onToggleExpand }) => {
    const current = overrides.find(entry => (toCategoryId(entry.id) || entry.id) === categoryId);
    const hasCustomStyle = current?.bold !== undefined || current?.italic !== undefined;
    const styleBadge = hasCustomStyle
        ? [current?.bold === true ? 'B' : current?.bold === false ? 'b' : '', current?.italic === true ? 'I' : current?.italic === false ? 'i' : ''].filter(Boolean).join('')
        : 'Aa';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                    type="color"
                    aria-label={`${label} color`}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    style={{ width: '20px', height: '20px', flexShrink: 0, border: 'none', background: 'none', cursor: 'pointer', padding: 0 }}
                />
                <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>{label}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{hint}</div>
                </div>
                <button
                    type="button"
                    aria-label={`Style ${label}`}
                    aria-expanded={isExpanded}
                    title={`Bold & italic options for ${label}`}
                    onClick={onToggleExpand}
                    style={{
                        flexShrink: 0,
                        padding: '2px 6px',
                        fontSize: '0.68rem',
                        fontWeight: hasCustomStyle ? 700 : 500,
                        fontStyle: current?.italic ? 'italic' : 'normal',
                        color: hasCustomStyle || isExpanded ? 'var(--accent)' : 'var(--text-dim)',
                        background: isExpanded ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                        border: `1px solid ${hasCustomStyle || isExpanded ? 'var(--accent)' : 'var(--border-modal)'}`,
                        borderRadius: '4px',
                        cursor: 'pointer',
                    }}
                >
                    {styleBadge}
                </button>
            </div>
            {isExpanded && (
                <div style={{ paddingLeft: '28px', paddingTop: '2px' }}>
                    <InlineCategoryTypography
                        categoryId={categoryId}
                        label={label}
                        kind={kind}
                        overrides={overrides}
                        setOverrides={setOverrides}
                    />
                </div>
            )}
        </div>
    );
};

// --- Component ---

export const EntityColorSettings: React.FC = () => {
    const {
        playerColor, setPlayerColor,
        npcColor, setNpcColor,
        objectColor,
        enemyColor, setEnemyColor,
        neutralColor, setNeutralColor,
        roomColor, setRoomColor,
        roomNameMatchesMap, setRoomNameMatchesMap,
        exitColorMatchesMap, setExitColorMatchesMap,
        theme,
        categoryOverrides, setCategoryOverrides,
        isRetroMode,
        retroEquipmentColors, setRetroEquipmentColors,
        retroVanillaEntityColors, setRetroVanillaEntityColors,
    } = useSettingsStore();

    const [expandedCategoryId, setExpandedCategoryId] = React.useState<string | null>(null);
    const toggleExpand = (id: string) => setExpandedCategoryId(prev => (prev === id ? null : id));

    const displayColor = (color: string, fallback = '#ffffff') => toColorInputHex(toThemeLinkedColor(color, theme), fallback);
    const storeInputColor = (color: string) => fromThemeLinkedColorInput(color, theme);
    const objFallback = objectColor.startsWith('rgba') ? '#fb923c' : objectColor;
    const exitColor = getInlineGlowColor('cat-exit', categoryOverrides, {}, theme) || '#8ab594';

    const rowProps = (categoryId: string, kind: EntityKind) => ({
        categoryId,
        kind,
        overrides: categoryOverrides,
        setOverrides: setCategoryOverrides,
        isExpanded: expandedCategoryId === categoryId,
        onToggleExpand: () => toggleExpand(categoryId),
    });

    return (
        <div style={{ paddingTop: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '12px' }}>
                <ColorSwatchRow {...rowProps('cat-ally', 'player')} label="Ally (Room)" hint="GMCP room players" value={displayColor(playerColor)} onChange={v => setPlayerColor(storeInputColor(v))} />
                <ColorSwatchRow {...rowProps('cat-ally-remote', 'player')} label="Ally (Who)" hint="Who-list players" value={toColorInputHex(getCategoryColor('cat-ally-remote', categoryOverrides, playerColor, theme))} onChange={v => setCategoryColor('cat-ally-remote', 'player', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-enemy', 'player')} label="Enemy" hint="Inline menus & logs" value={displayColor(enemyColor)} onChange={v => setEnemyColor(storeInputColor(v))} />
                <ColorSwatchRow {...rowProps('cat-neutral', 'player')} label="Neutral" hint="Inline menus & logs" value={displayColor(neutralColor)} onChange={v => setNeutralColor(storeInputColor(v))} />
                <ColorSwatchRow {...rowProps('cat-npc', 'npc')} label="NPCs" hint="Inline menus & logs" value={displayColor(npcColor)} onChange={v => setNpcColor(storeInputColor(v))} />
                <ColorSwatchRow {...rowProps('cat-mount', 'npc')} label="Mounts" hint="Room mounts" value={toColorInputHex(getCategoryColor('cat-mount', categoryOverrides, npcColor, theme))} onChange={v => setCategoryColor('cat-mount', 'npc', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-room-object', 'object')} label="Object (Room)" hint="Items on the ground" value={toColorInputHex(getCategoryColor('cat-room-object', categoryOverrides, objFallback, theme))} onChange={v => setCategoryColor('cat-room-object', 'object', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-inventory-object', 'object')} label="Object (Carried)" hint="Inventory items" value={toColorInputHex(getCategoryColor('cat-inventory-object', categoryOverrides, objFallback, theme))} onChange={v => setCategoryColor('cat-inventory-object', 'object', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-worn-object', 'object')} label="Object (Worn)" hint="Equipped items" value={toColorInputHex(getCategoryColor('cat-worn-object', categoryOverrides, objFallback, theme))} onChange={v => setCategoryColor('cat-worn-object', 'object', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-container-item', 'object')} label="Object (Container)" hint="Container items" value={toColorInputHex(getCategoryColor('cat-container-item', categoryOverrides, objFallback, theme))} onChange={v => setCategoryColor('cat-container-item', 'object', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-exit', 'exit')} label="Exits" hint="Room exit directions" value={toColorInputHex(exitColor)} onChange={v => setCategoryColor('cat-exit', 'exit', v, setCategoryOverrides, theme)} />
                <ColorSwatchRow {...rowProps('cat-room', 'room')} label="Room Names" hint="Room title links" value={displayColor(roomColor)} onChange={v => setRoomColor(storeInputColor(v))} />
            </div>

            <div style={{ marginTop: '12px' }}>
                <ToggleRow
                    label="Exits Match Destination Terrain"
                    description="Use the map terrain color of the room beyond each exit."
                    value={exitColorMatchesMap}
                    onToggle={() => setExitColorMatchesMap(!exitColorMatchesMap)}
                />
                <ToggleRow
                    label="Room Names Match Map Tile"
                    description="Use the map terrain color for room names."
                    value={roomNameMatchesMap}
                    onToggle={() => setRoomNameMatchesMap(!roomNameMatchesMap)}
                />
                {isRetroMode && (
                    <>
                        <ToggleRow
                            label="Equipment Colors"
                            description="Color gear names, item tiers, and condition labels in panels and the log."
                            value={retroEquipmentColors}
                            onToggle={() => setRetroEquipmentColors(!retroEquipmentColors)}
                        />
                        <ToggleRow
                            label="Vanilla Colors"
                            description="Use white for NPCs, objects, allies, and neutrals; enemies stay red."
                            value={retroVanillaEntityColors}
                            onToggle={() => setRetroVanillaEntityColors(!retroVanillaEntityColors)}
                        />
                    </>
                )}
            </div>
        </div>
    );
};
