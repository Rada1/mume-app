/** @file PromptConditionGroups.tsx - GMCP-only affect list for the retro character footer. */

import React, { useMemo } from 'react';
import { normalizeAffectName } from '../../utils/affectUtils';
import './PromptConditionGroups.css';

// --- Types Section ---
interface PromptConditionGroupsProps {
    gmcpAffects?: string[];
    isRiding?: boolean;
}

// --- Logic Section ---
const getAffectKind = (name: string): 'wounds' | 'needs' | 'affects' => {
    const normalized = normalizeAffectName(name);
    if (/\b(hunger|hungry|thirst|thirsty)\b/.test(normalized)) return 'needs';
    if (/\b(wound(?:ed)?|injur(?:y|ies|ed)|fractur(?:e|ed)|broken)\b/.test(normalized)) return 'wounds';
    return 'affects';
};

// --- Render Section ---
export const PromptConditionGroups: React.FC<PromptConditionGroupsProps> = ({ gmcpAffects, isRiding = false }) => {
    const affects = useMemo(() => {
        const seen = new Set<string>();
        return (gmcpAffects || []).flatMap(name => {
            const label = name.trim().replace(/[-_]+/g, ' ');
            const key = normalizeAffectName(label);
            if (!key || key === 'waiting' || seen.has(key)) return [];
            seen.add(key);
            return [{ key, label, kind: getAffectKind(label) }];
        });
    }, [gmcpAffects]);

    if (affects.length === 0 && !isRiding) return null;
    return <div className="retro-condition-groups-row" role="group" aria-label="Conditions and riding status">
        {affects.map(({ key, label, kind }) => <strong key={key} data-kind={kind} title={label}>{label}</strong>)}
        {isRiding && <strong data-kind="riding">riding</strong>}
    </div>;
};

export default React.memo(PromptConditionGroups);
