/** @file InlineCategoryTypography.tsx — Per-category inline button text styling controls. */
import React from 'react';
import type { CategoryOverride, EntityKind } from '../../types';
import { toCategoryId } from '../../utils/inlineActionModel';

// --- Logic Section ---
export const InlineCategoryTypography = ({ categoryId, label, kind, overrides, setOverrides }: {
    categoryId: string; label: string; kind: EntityKind; overrides: CategoryOverride[];
    setOverrides: (value: CategoryOverride[] | ((previous: CategoryOverride[]) => CategoryOverride[])) => void;
}) => {
    const current = overrides.find(entry => (toCategoryId(entry.id) || entry.id) === categoryId);
    const update = (field: 'bold' | 'italic', value: string) => setOverrides(previous => {
        const existing = previous.find(entry => (toCategoryId(entry.id) || entry.id) === categoryId);
        const next: CategoryOverride = { ...existing, id: categoryId, kind: existing?.kind || kind };
        if (value === 'default') delete next[field];
        else next[field] = value === 'on';
        return existing ? previous.map(entry => entry === existing ? next : entry) : [...previous, next];
    });
    return <div style={{ flexBasis: '100%', display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: '0.7rem', alignItems: 'center' }}>
        {(['bold', 'italic'] as const).map(field => <label key={field} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            {field === 'bold' ? 'Bold' : 'Italic'}
            <select aria-label={`${label} ${field}`} value={current?.[field] === undefined ? 'default' : current[field] ? 'on' : 'off'} onChange={event => update(field, event.target.value)}>
                <option value="default">Default</option><option value="on">On</option><option value="off">Off</option>
            </select>
        </label>)}
    </div>;
};
