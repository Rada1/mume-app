/** @file gearPanelUtils.ts — Turn captured MUME equipment lines into terminal rows. */
import type { DrawerLine, GearRecipient, GearRow, GmcpOccupant } from '../types';
import { extractMumeKeyword, isItemContainer } from './gameUtils';
import { getDrawerObjectKeyword, getObjectTraits, getRoomObjectKeyword, isEmptyObjectListing } from '../objects/objectTargetModel';
import { getOccupantCommandKeyword } from './occupantKeywordUtils';
import { normalizeOccupantType } from '../services/classification/normalizeOccupantType';

const ROOM_CHARACTER_TYPES = new Set(['ally', 'enemy', 'neutral', 'npc', 'mount', 'player', 'character', 'self', 'you', 'mob', 'mobile']);
export type { GearRecipient, GearRow } from '../types';

// --- Inventory type labels ---
const inventoryTypes = [
    ['trait-shield', 'Shield'], ['trait-armour', 'Armour'], ['trait-ammunition', 'Ammo'],
    ['trait-herb', 'Herb'], ['trait-food', 'Food'], ['trait-fluid-container', 'Drink'],
    ['trait-container', 'Container'], ['trait-lightsource', 'Light'], ['trait-jewelry', 'Jewelry'],
    ['trait-book', 'Book'], ['trait-tool', 'Tool'], ['trait-weapon', 'Weapon'],
] as const;

export function getInventoryItemType(row: GearRow): string | undefined {
    const traits = getObjectTraits(row.line);
    return inventoryTypes.find(([trait]) => traits.includes(trait))?.[1] ?? (row.isContainer ? 'Container' : undefined);
}

const MUME_DEFAULT_EQUIPMENT_ORDER = 'WSHbcahlfnwF-qB';
export const WORN_EQUIPMENT_SLOTS = [
    { key: 'wield', order: 'W', label: 'Wield', prefixes: ['<wielded>', '<wielded two-handed>', '<held in weapon hand>', '<held in both hands>', '<used with both hands>'] },
    { key: 'shield', order: 'S', label: 'Shield', prefixes: ['<held in shield hand>', '<worn as shield>'] },
    { key: 'head', order: 'H', label: 'On head', prefixes: ['<worn on head>'] },
    { key: 'body', order: 'b', label: 'On body', prefixes: ['<worn on body>'] },
    { key: 'about', order: 'c', label: 'About body', prefixes: ['<worn about body>'] },
    { key: 'arms', order: 'a', label: 'On arms', prefixes: ['<worn on arms>'] },
    { key: 'hands', order: 'h', label: 'On hands', prefixes: ['<worn on hands>'] },
    { key: 'legs', order: 'l', label: 'On legs', prefixes: ['<worn on legs>'] },
    { key: 'feet', order: 'f', label: 'On feet', prefixes: ['<worn on feet>'] },
    { key: 'neck', order: 'n', label: 'Around neck', prefixes: ['<worn around neck>'] },
    { key: 'wrists', order: 'w', label: 'On wrists', prefixes: ['<worn on wrists>'] },
    { key: 'finger', order: 'F', label: 'On finger', prefixes: ['<worn on finger>'] },
    { key: 'back', order: '-', label: 'On back', prefixes: ['<worn on back>'] },
    { key: 'across-back', order: 'q', label: 'Across back', prefixes: ['<worn across back>'] },
    { key: 'belt', order: 'B', label: 'On belt', prefixes: ['<worn as belt>', '<worn on belt>'] },
] as const;
const WORN_PREFIX_ORDER: Readonly<Record<string, string>> = Object.fromEntries(
    WORN_EQUIPMENT_SLOTS.flatMap(slot => slot.prefixes.map(prefix => [prefix, slot.order]))
) as Record<string, string>;

// --- Logic Section ---
export function getWornSlotLabel(prefix?: string): string | undefined {
    const raw = prefix?.replace(/[<>]/g, '').trim().replace(/\s+/g, ' ');
    if (!raw) return undefined;
    const normalized = raw.toLowerCase();
    if (normalized === 'wielded' || normalized === 'wield' || normalized === 'wielded two-handed' || normalized === 'held in both hands' || normalized === 'used with both hands') return 'Wield';

    let label = raw.replace(/^worn\s+/i, '');
    if (/^(?:used\s+)?as\s+/i.test(label)) label = label.replace(/^(?:used\s+)?as\s+/i, '');
    return label ? label[0]!.toUpperCase() + label.slice(1) : undefined;
}

export function sortWornGearRows(rows: GearRow[]): GearRow[] {
    return rows
        .map((row, index) => {
            const prefix = row.line.prefix?.trim().toLowerCase() || '';
            const slot = WORN_PREFIX_ORDER[prefix];
            const order = slot ? MUME_DEFAULT_EQUIPMENT_ORDER.indexOf(slot) : -1;
            return { row, index, order: order < 0 ? Number.MAX_SAFE_INTEGER : order };
        })
        .sort((a, b) => a.order - b.order || a.index - b.index)
        .map(({ row }) => row);
}

export function toGearRow(line: DrawerLine): GearRow | null {
    if (!line.isItem || line.isHeader) return null;
    const raw = line.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!raw || isEmptyObjectListing(raw)) return null;
    const conditionMatch = raw.match(/\s+(\([^)]*\))$/);
    const condition = conditionMatch?.[1] ?? '';
    const withoutCondition = condition ? raw.slice(0, -condition.length).trim() : raw;
    const articleMatch = withoutCondition.match(/^(a|an|the)\s+/i);
    const article = articleMatch?.[0].trim() ?? '';
    const name = article ? withoutCondition.slice(articleMatch![0].length) : withoutCondition;
    return {
        line,
        slot: line.prefix?.trim() ?? '',
        slotLabel: getWornSlotLabel(line.prefix) ?? '',
        article,
        name,
        condition,
        noun: getDrawerObjectKeyword(line),
        isContainer: Boolean(line.isContainer || isItemContainer(line.text)),
    };
}

export function toNearbyGearRows(items: GmcpOccupant[]): GearRow[] {
    const rows = items.flatMap((item, index) => {
        if (ROOM_CHARACTER_TYPES.has((normalizeOccupantType(item) || '').toLowerCase())) return [];
        const name = item.name || item.short || item.shortdesc || item.keyword || item.desc || '';
        const keyword = getRoomObjectKeyword(item, name);
        if (!name.trim() || !keyword) return [];
        const id = String(item.objectId || item.id || `${keyword}:${index}`);
        const line: DrawerLine = {
            id: `roomitems:${id}`,
            text: name,
            html: name,
            isItem: true,
            isContainer: isItemContainer(name),
            entityId: id,
            context: keyword
        };
        const row = toGearRow(line);
        return row ? [{ row, keyword }] : [];
    });
    const totals = new Map<string, number>();
    rows.forEach(({ keyword }) => totals.set(keyword, (totals.get(keyword) || 0) + 1));
    const seen = new Map<string, number>();
    return rows.map(({ row, keyword }) => {
        const ordinal = (seen.get(keyword) || 0) + 1;
        seen.set(keyword, ordinal);
        return { ...row, noun: (totals.get(keyword) || 0) > 1 ? `${ordinal}.${keyword}` : keyword };
    });
}

export function getGearRecipients(
    entities: Array<GmcpOccupant | string>,
    characterName: string
): GearRecipient[] {
    const rows = entities.flatMap((entity, index) => {
        const name = typeof entity === 'string'
            ? entity.trim()
            : (entity.name || entity.short || entity.shortdesc || entity.keyword || '').trim();
        if (!name || name.toLowerCase() === characterName.toLowerCase()) return [];
        const type = typeof entity === 'string' ? '' : normalizeOccupantType(entity)?.toLowerCase() || '';
        if (type === 'you' || type === 'self') return [];
        const noun = typeof entity === 'string'
            ? getOccupantCommandKeyword({ name }, name)
            : getOccupantCommandKeyword(entity, name);
        if (!noun) return [];
        const id = typeof entity === 'string' ? `${noun}:${index}` : String(entity.id || `${noun}:${index}`);
        const kind: GearRecipient['kind'] = typeof entity !== 'string' && (entity.pc === false || entity.pc === 0
            || ['npc', 'mob', 'mobile', 'mount'].includes(type)) ? 'npc' : 'player';
        return [{ id, label: name.replace(/^[*-]+|[*-]+$/g, ''), noun, kind }];
    });
    const totals = new Map<string, number>();
    rows.forEach(row => totals.set(row.noun, (totals.get(row.noun) || 0) + 1));
    const seen = new Map<string, number>();
    return rows.map(row => {
        const ordinal = (seen.get(row.noun) || 0) + 1;
        seen.set(row.noun, ordinal);
        return {
            ...row,
            noun: (totals.get(row.noun) || 0) > 1 ? `${ordinal}.${row.noun}` : row.noun
        };
    });
}

export function getContainerCommand(line: DrawerLine, lines: DrawerLine[]): string | null {
    const keyword = extractMumeKeyword(line.text);
    if (!keyword) return null;
    let ordinal = 0;
    for (const item of lines) {
        if (item.isItem && extractMumeKeyword(item.text) === keyword) ordinal++;
        if (item.id === line.id) break;
    }
    return `look in ${ordinal}.${keyword}`;
}

export function visibleContainerLine(line: DrawerLine): boolean {
    const text = line.text.replace(/<[^>]*>/g, '').trim().toLowerCase();
    if (text.includes('empty')) return true;
    return !line.isHeader && Boolean(text) && !text.startsWith('in ') && !text.startsWith('when you look') && !text.endsWith(':');
}
