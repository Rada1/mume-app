/**
 * @file HudButtonSettings.tsx
 * @description HUD button set selector and Design Mode layout controls.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Grid, Layers, Plus, Settings2 } from 'lucide-react';
import { SettingsCard, ToggleRow } from './SettingHelpers';

// --- Props ---

interface HudButtonSettingsProps {
    isEditMode: boolean;
    setIsEditMode: (val: boolean) => void;
    isGridEnabled: boolean;
    setIsGridEnabled: (val: boolean) => void;
    createButton: () => void;
    setIsSetManagerOpen: (val: boolean) => void;
    activeSet: string;
    availableSets: string[];
    setActiveSet: (set: string) => void;
}

// --- Component ---

export const HudButtonSettings: React.FC<HudButtonSettingsProps> = ({
    isEditMode,
    setIsEditMode,
    isGridEnabled,
    setIsGridEnabled,
    createButton,
    setIsSetManagerOpen,
    activeSet,
    availableSets,
    setActiveSet,
}) => {
    const [isSetDropdownOpen, setIsSetDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsSetDropdownOpen(false);
            }
        };
        if (isSetDropdownOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isSetDropdownOpen]);

    return (
        <>
            <SettingsCard
                title="Active Button Set"
                subtitle="Select which button set is active on your HUD."
                headerRight={
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setIsSetManagerOpen(true)}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', whiteSpace: 'nowrap', margin: 0 }}
                    >
                        <Settings2 size={16} /> Manage Sets
                    </button>
                }
            >
                <div ref={dropdownRef} style={{ position: 'relative' }}>
                    <div
                        onClick={() => setIsSetDropdownOpen(o => !o)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '10px',
                            padding: '8px 12px', borderRadius: '6px', cursor: 'pointer',
                            border: '1px solid var(--accent)',
                            background: 'rgba(var(--accent-rgb, 244,143,60), 0.08)',
                            userSelect: 'none',
                        }}
                    >
                        <Layers size={14} color="var(--accent)" />
                        <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 600 }}>{activeSet}</span>
                        <ChevronDown size={14} style={{ opacity: 0.6, transition: 'transform 0.2s', transform: isSetDropdownOpen ? 'rotate(180deg)' : 'none' }} />
                    </div>
                    {isSetDropdownOpen && (
                        <div style={{
                            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 100,
                            background: 'var(--bg-panel)', border: '1px solid var(--border-modal)',
                            borderRadius: '6px', overflow: 'hidden',
                            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                            maxHeight: '220px', overflowY: 'auto',
                        }}>
                            {availableSets.map(set => (
                                <div
                                    key={set}
                                    onClick={() => { setActiveSet(set); setIsSetDropdownOpen(false); }}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '10px',
                                        padding: '9px 12px', cursor: 'pointer',
                                        background: activeSet === set ? 'rgba(var(--accent-rgb, 244,143,60), 0.1)' : 'transparent',
                                        borderBottom: '1px solid var(--border-modal)',
                                    }}
                                >
                                    <Layers size={13} style={{ opacity: activeSet === set ? 1 : 0.35, color: activeSet === set ? 'var(--accent)' : undefined }} />
                                    <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: activeSet === set ? 600 : 400 }}>{set}</span>
                                    {activeSet === set && <Check size={13} color="var(--accent)" />}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </SettingsCard>

            <SettingsCard title="Design Mode" subtitle="Enable to drag, resize, and customize your HUD buttons.">
                <ToggleRow
                    first
                    label="Design Mode"
                    description="Turn on layout editing directly on the HUD."
                    value={isEditMode}
                    onToggle={() => setIsEditMode(!isEditMode)}
                />
                {isEditMode && (
                    <>
                        <ToggleRow
                            label="Snap to Grid"
                            description="Align dragged HUD buttons to the layout grid."
                            value={isGridEnabled}
                            onToggle={() => setIsGridEnabled(!isGridEnabled)}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-modal)' }}>
                            <Grid size={16} color="var(--text-dim)" />
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={createButton}
                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '8px 14px', margin: 0, width: '100%' }}
                            >
                                <Plus size={16} /> New Button
                            </button>
                        </div>
                    </>
                )}
            </SettingsCard>
        </>
    );
};
