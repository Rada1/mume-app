/** @file Prepares captured inspection text for the inline target popover. */

import type { DrawerLine } from '../types';
import { stripAnsiCodes } from '../utils/ansi';
import { isLikelyCargoLine } from '../utils/mountCargoUtils';

// --- Logic Section ---

const equipmentSlot = /^(?:(?:wielded|held|worn|used)(?:\s+.+)?|light source)$/i;
const inlineEquipmentSlot = /^(?:<|&lt;)([^>&]+)(?:>|&gt;)/i;

export function getQuickTargetInspectionRows(lines: readonly DrawerLine[], corpse: boolean) {
    let equipment = false;
    return lines.filter(line => !line.isHeader && (!corpse || isLikelyCargoLine(line))).map(line => {
        const raw = stripAnsiCodes(line.text);
        const inlineSlot = raw.match(inlineEquipmentSlot)?.[1] ??
            stripAnsiCodes(line.rawText).match(inlineEquipmentSlot)?.[1];
        const text = raw.replace(inlineEquipmentSlot, '').replace(/<[^>]*>/g, '').trim();
        const heading = !corpse && /\bis using:\s*$/i.test(text);
        const candidate = (line.prefix || inlineSlot || '').replace(/<|>|&lt;|&gt;/g, '').trim();
        const slot = equipment && !heading && equipmentSlot.test(candidate) ? candidate : '';

        if (heading) equipment = true;
        else if (/\b(?:is (?:not )?carrying|carries)\b/i.test(text)) equipment = false;

        return { text, heading, slot };
    }).filter(line => line.text);
}

// --- Examine sections ---
export const getSceneInspection = (rows: ReturnType<typeof getQuickTargetInspectionRows>) => {
    const description: string[] = [];
    const equipment: { slot: string; text: string }[] = [];
    const carrying: string[] = [];
    let name: string | undefined;
    let condition: string | undefined;
    let hasCarrying = false;
    let inCarrying = false;
    for (const row of rows) {
        if (row.slot) {
            equipment.push({ slot: row.slot, text: row.text });
            continue;
        }
        const health = /^(.+?) is in (?:(?:an?|the) )?(.+? condition)[.!]?$/i.exec(row.text);
        if (health) {
            name ??= health[1];
            condition = health[2];
            continue;
        }
        const gearHeading = /^(.+?) is using:\s*$/i.exec(row.text);
        if (gearHeading) {
            name ??= gearHeading[1];
            inCarrying = false;
            continue;
        }
        const carryingHeading = /^(.+?) (?:is carrying:|carries:|is not carrying anything[.!]?)$/i.exec(row.text);
        if (carryingHeading) {
            name ??= carryingHeading[1];
            hasCarrying = true;
            inCarrying = /:$/.test(row.text);
            continue;
        }
        (inCarrying ? carrying : description).push(row.text);
    }
    return { name, condition, description, equipment, carrying, hasCarrying };
};
