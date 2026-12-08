/** @file terminalGroupHealing.ts - Finds hurt group members and locally reachable targets. */
import type { GroupMember } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { getGroupMemberName, getGroupMemberVitalPercent } from './groupMemberStatus';

// --- Group healing context ---
export const getHurtGroupHealing = (members: GroupMember[], entries: CommandActionTargetEntry[], character: string) => {
    const hurt = members.flatMap(member => {
        const name = getGroupMemberName(member).trim();
        if (!name || member.type === 'you' || name.toLowerCase() === character.toLowerCase()) return [];
        const status = String(member['hp-string'] || '').trim().toLowerCase();
        const percent = getGroupMemberVitalPercent(member, 'health');
        const needsHeal = /^(hurt|wounded|bad|awful|dying|stunned|incapacitated|unconscious)$/.test(status)
            || (!/^(healthy|fine)$/.test(status) && percent !== null && percent <= 66);
        return needsHeal ? [{ name, percent: percent ?? 66 }] : [];
    }).sort((a, b) => a.percent - b.percent);
    const target = hurt.flatMap(member => entries.filter(entry => entry.scope === 'room'
        && (entry.group === 'players' || entry.group === 'npcs')
        && [entry.context, entry.keyword, entry.label].some(value => value?.trim().toLowerCase() === member.name.toLowerCase())))[0];
    return { needed: hurt.length > 0, target };
};
