/**
 * @file SettingHelpers.tsx
 * @description Shared UI helper components for settings panels.
 */

import React from 'react';

export const ToggleRow: React.FC<{
    label: string;
    description: string;
    value: boolean;
    onToggle: () => void;
    badge?: string;
    first?: boolean;
    disabled?: boolean;
}> = ({ label, description, value, onToggle, badge, first, disabled = false }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', ...(first ? {} : { marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-modal)' }) }}>
        <div style={{ flex: '1 1 200px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label className="setting-label" style={{ color: 'var(--text-primary)', margin: 0 }}>{label}</label>
                {badge && <span style={{ fontSize: '0.65rem', background: 'var(--accent)', color: '#000', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold', letterSpacing: '0.5px' }}>{badge}</span>}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>{description}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.8rem', color: value ? 'var(--accent)' : '#64748b' }}>{value ? 'ON' : 'OFF'}</span>
            <button
                className={`setting-toggle ${value ? 'active' : ''}`}
                onClick={onToggle}
                type="button" role="switch" aria-label={label} aria-checked={value} disabled={disabled}
                style={{ height: '24px', width: '45px', position: 'relative', border: 'none', backgroundColor: value ? 'var(--accent)' : 'var(--input-bg)', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.3s' }}
            >
                <div style={{ width: '20px', height: '20px', background: '#fff', borderRadius: '50%', position: 'absolute', top: '2px', left: value ? '22px' : '2px', transition: 'all 0.3s' }} />
            </button>
        </div>
    </div>
);

export const SettingSlider: React.FC<{
    label: string;
    description: string;
    value: number;
    max: number;
    onChange: (value: number) => void;
    step?: number;
    displayValue?: string;
}> = ({ label, description, value, max, onChange, step = 0.01, displayValue }) => (
    <label style={{ display: 'grid', gridTemplateColumns: 'minmax(130px, 1fr) minmax(100px, 1.4fr) 42px', alignItems: 'center', gap: '8px', padding: '7px 0' }}>
        <span>
            <span className="setting-label" style={{ display: 'block', margin: 0 }}>{label}</span>
            <span style={{ display: 'block', color: 'var(--text-dim)', fontSize: '0.68rem', marginTop: '3px' }}>{description}</span>
        </span>
        <input
            type="range"
            aria-label={label}
            min={0}
            max={max}
            step={step}
            value={value}
            onChange={event => onChange(Number(event.target.value))}
            style={{ width: '100%' }}
        />
        <output style={{ color: 'var(--text-dim)', fontSize: '0.72rem', textAlign: 'right' }}>{displayValue ?? `${Math.round(value * 100)}%`}</output>
    </label>
);
