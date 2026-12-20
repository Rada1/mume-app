/** @file useDesktopCombatRoster.ts — Project active group and opponent health for the desktop rail. */
import { useMemo } from 'react';
import { useActiveCombat, useActiveRoom, useActiveVitals } from '../stores/useActiveGameState';
import { getGroupMemberDetails, getGroupMemberHits, getGroupMemberMana, getGroupMemberMoves, getGroupMemberName, getGroupMemberVitalPercent } from '../utils/groupMemberStatus';
import { getVitalStatusPercent } from '../utils/vitalStatus';
import type { DesktopCombatRosterRow } from '../types';

// --- Logic Section ---
const normalizeActorName = (name: string): string => name.trim().replace(/^(?:a|an|the)\s+/i, '').toLowerCase();

const matchesRoomList = (name: string, list: Array<{ name?: string; short?: string }> = []): boolean => {
    const target = normalizeActorName(name);
    if (!target) return false;
    return list.some(entry => {
        const candidate = normalizeActorName(entry.short || entry.name || '');
        return Boolean(candidate && (candidate === target || candidate.includes(target) || target.includes(candidate)));
    });
};

const hasManaStat = (mana: string, percent: number | null): boolean => {
    const trimmed = mana.trim().toLowerCase();
    if (!trimmed || /^(unknown|none|n\/a|-|—|0\/0)$/.test(trimmed)) return false;
    if (trimmed === '0' && percent === null) return false;
    return true;
};

export function useDesktopCombatRoster(characterName: string) {
    const { groupMembers, opponentName, opponentHealthStatus, bufferName, bufferHealthStatus } = useActiveCombat();
    const { roomNpcs = [], roomPlayers = [] } = useActiveRoom();
    const { inCombat, hp, maxHp } = useActiveVitals();
    const selfPercent = maxHp > 0 ? Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100))) : null;
    const buffer = useMemo(() => {
        const name = bufferName?.trim();
        if (!inCombat || !name) return null;
        return {
            name,
            health: bufferHealthStatus || 'Unknown',
            percent: getVitalStatusPercent('health', bufferHealthStatus)
        };
    }, [inCombat, bufferName, bufferHealthStatus]);
    const selfHealth = useMemo(() => ({
        name: characterName || 'You',
        health: selfPercent !== null ? `${selfPercent}%` : '—',
        percent: selfPercent
    }), [characterName, selfPercent]);
    const rows = useMemo(() => {
        const opponent: DesktopCombatRosterRow[] = inCombat && opponentName ? [{
            id: 'opponent',
            name: opponentName,
            health: opponentHealthStatus || 'Unknown',
            percent: getVitalStatusPercent('health', opponentHealthStatus),
            kind: 'opponent',
            isNpc: matchesRoomList(opponentName, roomNpcs)
                ? true
                : matchesRoomList(opponentName, roomPlayers)
                    ? false
                    : /\s/.test(opponentName.trim()) || /^[a-z]/.test(opponentName.trim())
        }] : [];
        const self = characterName.trim().toLowerCase();
        const group: DesktopCombatRosterRow[] = groupMembers.flatMap(member => {
            const name = getGroupMemberName(member).trim();
            if (!name || name.toLowerCase() === self) return [];
            const mana = getGroupMemberMana(member).trim();
            const manaPercent = getGroupMemberVitalPercent(member, 'mana');
            const moves = getGroupMemberMoves(member).trim();
            const state = getGroupMemberDetails(member).join(', ');
            const isNpc = member.isNpc === true
                || member.pc === false
                || member.pc === 0
                || member.type?.toLowerCase() === 'npc'
                || (matchesRoomList(name, roomNpcs) && !matchesRoomList(name, roomPlayers));
            const details = [
                { label: 'State', value: state },
                { label: 'Room', value: member.room || '' }
            ].filter(detail => detail.value.trim());
            return [{
                id: `group:${member.id || name}`,
                name,
                health: getGroupMemberHits(member) || 'Unknown',
                percent: getGroupMemberVitalPercent(member, 'health'),
                kind: 'group' as const,
                isNpc,
                mana: hasManaStat(mana, manaPercent) ? { value: mana, percent: manaPercent } : undefined,
                moves: moves ? { value: moves, percent: getGroupMemberVitalPercent(member, 'move') } : undefined,
                details
            }];
        });
        return [...opponent, ...group];
    }, [inCombat, opponentName, opponentHealthStatus, groupMembers, characterName, roomNpcs, roomPlayers]);
    const bufferGroupId = useMemo(() => {
        if (!buffer) return null;
        const target = normalizeActorName(buffer.name);
        if (!target) return null;
        const match = rows.find(row => {
            if (row.kind !== 'group') return false;
            const candidate = normalizeActorName(row.name);
            return Boolean(candidate && (candidate === target || candidate.includes(target) || target.includes(candidate)));
        });
        return match?.id ?? null;
    }, [buffer, rows]);
    return { rows, inCombat, buffer, bufferGroupId, selfHealth };
}
