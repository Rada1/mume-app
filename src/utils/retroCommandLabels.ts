/** @file retroCommandLabels.ts — Display names and intent labels for Retro command rows. */
import { INLINE_ABILITY_FAMILIES, type InlineAbilityFamily } from './inlineAbilityActions';
import { getSwipeCommandTextColor, getCommandColorIntentLabel } from './swipeCommandColors';

// --- Logic Section ---
const abilityLabels: Record<InlineAbilityFamily, string> = {
    offense: 'Offensive',
    buffs: 'Buff',
    healing: 'Healing',
    control: 'Control',
    support: 'Support',
    mount: 'Mount',
    utility: 'Utility',
    doors: 'Doors',
    'object-magic': 'Item Magic',
    resurrection: 'Resurrection'
};

const abilityTypes = new Map<string, string>();
for (const family of Object.keys(abilityLabels) as InlineAbilityFamily[]) {
    for (const abilities of Object.values(INLINE_ABILITY_FAMILIES[family])) {
        for (const ability of abilities) {
            const name = ability.toLowerCase();
            if (!abilityTypes.has(name)) abilityTypes.set(name, abilityLabels[family]);
        }
    }
}
abilityTypes.set('raise dead', abilityLabels.resurrection);
abilityTypes.set('armor', abilityLabels.buffs);
abilityTypes.set('cure critical', abilityLabels.healing);
abilityTypes.set('detect poison', 'Detection');

export const getRetroCastSpell = (command: string) => command.trim().match(/^(?:cast|c)\s+['"]([^'"]+)['"]/i)?.[1];

export const getRetroCommandType = (command: string, color = getSwipeCommandTextColor(command)): string | undefined => {
    const spell = getRetroCastSpell(command);
    const name = spell || command.trim().split(/\s+/)[0];
    return abilityTypes.get(name.toLowerCase()) ?? getCommandColorIntentLabel(color) ?? (spell ? 'Spell' : undefined);
};
