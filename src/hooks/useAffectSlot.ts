/** @file useAffectSlot.ts — Static two-tier affects summary without rotation. */
import { useEffect, useState } from 'react';
import { useActiveVitals } from '../stores/useActiveGameState';
import { useModeStore } from '../stores/useModeStore';
import { getAffectChipTone, normalizeAffectName } from '../utils/affectUtils';
import { useActiveEffectTimers } from './useActiveEffectTimers';

// --- Priority and timer matching ---
const priority = (key: string, minutes?: number) => {
    if (getAffectChipTone(key) === 'poison' || /^(poisoned|bleeding|blind(ness|ed)?)$/.test(key)) return 0;
    if (/\b(hung(er|ry)|thirsty?|exhausted|wound(ed)?|injur(y|ies|ed)|fractur(e|ed)|broken)\b/.test(key)) return 1;
    if (minutes && minutes <= 2) return 2;
    return key === 'noquit' ? 4 : 3;
};

export function useAffectSlot() {
    const { gmcpAffects, conditions, isRiding, position, characterInfo } = useActiveVitals();
    const replay = useModeStore(state => state.mode === 'replay' || state.mode === 'scrubbing');
    const timers = useActiveEffectTimers();
    const [, refresh] = useState(0);
    const now = Date.now();
    const [open, setOpen] = useState(false);
    const seen = new Set<string>(['waiting', '']);
    // --- A vitals packet can omit group needs and spells reported by stat. ---
    const selfTimers = timers.filter(t => !replay && t.kind !== 'cooldown' && (!t.expiresAt || t.expiresAt > now) &&
        (!t.target || ['self', characterInfo.name?.toLowerCase()].includes(t.target.toLowerCase())));
    const names = [
        ...(gmcpAffects ?? []),
        ...Object.keys(conditions ?? {}).filter(key => conditions?.[key]),
        ...(characterInfo.affectedBy ?? []).filter(name => conditions?.[normalizeAffectName(name)] !== false),
        ...selfTimers.map(timer => timer.name),
    ];
    if (isRiding || /^(mounted|riding)$/i.test(position)) names.push('riding');
    const entries = names.flatMap(name => {
        const key = normalizeAffectName(name);
        if (seen.has(key)) return [];
        seen.add(key);
        const timer = selfTimers.find(t => [t.name, t.catalogId].some(value => normalizeAffectName(value) === key));
        const minutes = timer?.expiresAt ? Math.ceil((timer.expiresAt - now) / 60000) : undefined;
        const duration = minutes ? (timer?.confidence === 'confirmed' ? '' : '~') + minutes + 'm' : '';
        return [{ key, label: name.trim().replace(/[-_]+/g, ' '), duration, rank: priority(key, minutes) }];
    }).sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key));

    const expiresAt = Math.min(...selfTimers.map(t => t.expiresAt ?? Infinity));
    useEffect(() => {
        if (!Number.isFinite(expiresAt)) return;
        const id = window.setTimeout(() => refresh(tick => tick + 1), Math.min(10000, expiresAt - Date.now()));
        return () => window.clearTimeout(id);
    }, [expiresAt, now]);

    useEffect(() => {
        if (!entries.length && open) setOpen(false);
    }, [entries.length, open]);

    const inlineEntries = entries.filter(entry => entry.rank <= 2 || entry.key === 'riding');
    const passiveCount = entries.length - inlineEntries.length;
    const hasExpiring = entries.some(entry => entry.rank === 2);

    return { entries, inlineEntries, passiveCount, hasExpiring, open, setOpen };
}
