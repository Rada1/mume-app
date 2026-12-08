/** @file compactCombatActions.ts — Recognizes verbose bash and spell results in the game log. */

// --- Combat action and spell patterns ---
const bash = /^\s*(.+?)\s+(?:send|sends)\s+(.+?)\s+sprawling with (?:a |your |his |her |its |their )?(?:powerful )?bash[.!]\s*$/i;
const spellResults = [
    [/^\s*Your fireball completely envelops (.+?) in flames[.!]$/i, 'Fireball hits '],
    [/^\s*Your fireball hits (.+?) with full force, causing an immediate death[.!]$/i, 'Fireball kills '],
    [/^\s*The lightning bolts? hits? (.+?) with full impact[.!]$/i, 'Lightning bolt hits '],
    [/^\s*You spray (.+?) with many-coloured rays of bright light[.!]?$/i, 'You cast colour spray on '],
    [/^\s*You burn (.+?)[.!]$/i, 'You cast burning hands on '],
    [/^\s*You encase (.+?) in a blue transparent (?:wall|shield)[.!]$/i, 'You cast armour on '],
] as const;

// Match only distinctive results where the spell can be identified from the line.
const spellNotices = [
    [/^Your magic armour is revitalised\.$/i, 'Armour renewed'],
    [/^Your protection is revitalised\.$/i, 'Shield renewed'],
    [/^You feel a renewed light shine upon you\.$/i, 'Bless renewed'],
    [/^You are surrounded by a misty shroud\.$/i, 'Shroud applied'],
    [/^An energy begins to flow within your legs as your body becomes lighter\.$/i, 'Breath of briskness applied'],
    [/^Your scratches and bruises disappear\.$/i, 'Cure light heals you'],
    [/^You begin to see scars fade away and a feeling of health comes over you\.$/i, 'Cure serious heals you'],
    [/^A magic mushroom suddenly appears\.$/i, 'Create food produces a mushroom'],
    [/^The earth trembles beneath your feet!$/i, 'Earthquake shakes the ground'],
    [/^A shimmering portal appears, giving hints about the other side of it\.$/i, 'A portal opens'],
] as const;

// --- Compact action spans ---
export function getCompactCombatAction(text: string, isCombat: boolean) {
    const bashMatch = bash.exec(text);
    if (bashMatch) {
        const [, actor, target] = bashMatch;
        const actorStart = text.indexOf(actor);
        const targetStart = text.indexOf(target, actorStart + actor.length);
        return {
            actor: { start: actorStart, end: actorStart + actor.length },
            verb: /^you$/i.test(actor) ? 'bash' : 'bashes',
            target: { start: targetStart, end: targetStart + target.length },
            prefix: '',
        };
    }
    for (const [pattern, prefix] of spellResults) {
        if (!isCombat && prefix === 'You cast burning hands on ') continue;
        const match = pattern.exec(text);
        if (!match) continue;
        const start = text.lastIndexOf(match[1]);
        return { prefix, target: { start, end: start + match[1].length } };
    }
    for (const [pattern, prefix] of spellNotices) {
        if (pattern.test(text.trimStart())) return { prefix };
    }
    return null;
}
