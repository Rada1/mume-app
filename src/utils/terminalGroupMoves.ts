/** @file terminalGroupMoves.ts - Finds tired groupmates and reachable targets. */
import type { GroupMember } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { getGroupMemberName, getGroupMemberVitalPercent } from './groupMemberStatus';
import { getVitalStatusPercent } from './vitalStatus';

// --- Group movement context ---
export const getTiredGroupMoves = (members: GroupMember[], entries: CommandActionTargetEntry[], character: string) => {
    const tired = members.flatMap(member => {
        const name = getGroupMemberName(member).trim();
        if (!name || member.type === 'you' || name.toLowerCase() === character.toLowerCase()) return [];
        const percent = getVitalStatusPercent('move', member['mp-string']) ?? getGroupMemberVitalPercent(member, 'move');
        return percent !== null && percent <= 57 ? [{ name, percent }] : [];
    }).sort((a, b) => a.percent - b.percent);
    const target = tired.flatMap(member => entries.filter(entry => entry.scope === 'room'
        && (entry.group === 'players' || entry.group === 'npcs')
        && [entry.context, entry.keyword, entry.label].some(value => value?.trim().toLowerCase() === member.name.toLowerCase())))[0];
    return { needed: tired.length > 0, target };
};
