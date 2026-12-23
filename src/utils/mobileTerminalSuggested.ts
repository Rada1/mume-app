/** @file mobileTerminalSuggested.ts — Condition- and room-driven auto-pointed Suggested tiles sharing the All tile structure. */
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from '../hooks/useMobileTerminalDeck';
import { getCommandTreeCurrentTarget } from './commandTreeCurrentTarget';
import { createButton } from './buttonFactory';
import { getTerminalAbilityGroup } from './mobileTerminalVerbGroups';
import { getTerminalCommandShortLabel, MOBILE_TERMINAL_TAKE_ALL } from './mobileTerminalDeck';
import { getMobileTileTargetToken } from './mobileTileTargetToken';
import { getMobileTakeAllCommands } from './mobileTakeAll';
import { COMMAND_TREE_SHOP_BUTTONS } from './commandTreeShop';

export interface SuggestedTerminalTile extends MobileTerminalTile {
    suggestedKey: string;
    suggestedLabel: string;
    suggestedAccent: string;
    suggestedCommand: CustomButton;
    suggestedTarget?: CommandActionTargetEntry;
}

const SELL_MOUNT_BUTTON: CustomButton = createButton({ id: 'mobile-terminal-sell-mount', label: 'Sell mount loot', command: 'sell mount loot', setId: 'Shop', color: '#eab308' });
const EXAMINE_CORPSE_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-examine-corpse', label: 'examine corpse', command: 'examine corpse', setId: 'Loot', color: '#eab308',
});
const GET_OBJECT_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-get-object', label: 'Get', command: 'get %n', setId: 'Move', color: '#eab308',
});
const RESIZE_SHOP_BUTTON: CustomButton = createButton({ id: 'v2-shop-resize', label: 'Resize', command: 'resize %n', setId: 'trait-shopkeeper' });
const SELL_PREDICTION_COMMANDS: CustomButton[] = [
    COMMAND_TREE_SHOP_BUTTONS.find(button => /^sell\b/i.test(button.command))!,
    COMMAND_TREE_SHOP_BUTTONS.find(button => /^mend\b/i.test(button.command))!,
    RESIZE_SHOP_BUTTON,
    COMMAND_TREE_SHOP_BUTTONS.find(button => /^value\b/i.test(button.command))!,
];
const RENT_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-rent', label: 'Rent', command: 'rent', setId: 'Rent', color: '#f59e0b',
});
const RIDE_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-ride', label: 'Ride', command: 'ride %n', setId: 'Mounts', color: '#44ff70',
});
const LEAD_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-lead', label: 'Lead', command: 'lead', setId: 'Mounts', color: '#44ff70',
});
const FOLLOWERS_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-command-followers', label: 'Command', command: 'order followers', setId: 'rangerskilllist', actionType: 'modifier',
});
const SEEK_RIVENDELL_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-seek-rivendell', label: 'Seek', command: 'seek rivendell', setId: 'Navigation', color: '#69b68f',
});
const CAMP_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-camp', label: 'Camp', command: 'camp', setId: 'Modify', color: '#f59e0b',
});
const REVEAL_BUTTON: CustomButton = createButton({ id:'mobile-terminal-reveal-quick', label:'Reveal', command:'reveal q', setId:'Observe' });
const FOLLOW_BUTTON: CustomButton = createButton({ id:'mobile-terminal-follow-inviter', label:'Follow', command:'follow %n', setId:'Group' });
const COOK_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-cook', label: 'Cook', command: 'cook %n', setId: 'Use', color: '#fb923c',
});
const CRUSH_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-crush', label: 'Crush', command: 'crush %n', setId: 'Use', color: '#86efac',
});
const BUTCHER_CORPSE_BUTTON = createButton({ id:'prediction-butcher-corpse', label:'Butcher', command:'butcher %n', setId:'trait-corpse' });
const DRAIN_CORPSE_BUTTON = createButton({ id:'prediction-drain-corpse', label:'Drain', command:'drain %n', setId:'trait-corpse' });
const EAT_BUTTON = createButton({ id:'prediction-consume-eat', label:'Eat', command:'eat %n', setId:'trait-food' });
const DRINK_BUTTON = createButton({ id:'prediction-consume-drink', label:'Drink', command:'drink %n', setId:'trait-drink' });
const FILL_WATER_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-fill-water', label: 'Fill', command: 'pour water %n', setId: 'Use', color: '#38bdf8',
});
const CRUSHABLE_HERB_PATTERN = /\b(?:honeycomb)\b/i;
const FLUID_CONTAINER_PATTERN = /\b(waterskin|skin|flask|canteen|bottle|jug|pitcher|cup|goblet|mug|bowl|vessel|vial|barrel|keg|flagon|carafe)\b/i;
const WATER_SOURCE_PATTERN = /\b(fountain|well|spring|basin|trough|pool)\b/i;

const MOUNT_PATTERN = /\b(?:horse|pony|mule|mount|steed|warg|donkey|packhorse|warhorse|dales-pony)\b/i;
const FIXTURE_PATTERN = /\b(?:sign|bulletin\s+board|board|fountain|statue|plaque|well|pillar|bench|table|altar|notice)\b/i;
const CONTROL_SPELL_ORDER = ['blindness', 'sleep', 'silence', 'charm', 'hold', 'fear', 'curse', 'dispel magic'];
const CONTROL_SWIPES: SwipeDirection[] = ['up', 'right', 'down', 'left', 'nw', 'ne', 'sw', 'se'];

const isMountEntry = (entry: CommandActionTargetEntry): boolean =>
    entry.category === 'cat-mount' || MOUNT_PATTERN.test(entry.label) || MOUNT_PATTERN.test(entry.keyword);

const isFixtureEntry = (entry: CommandActionTargetEntry): boolean =>
    FIXTURE_PATTERN.test(entry.label) || FIXTURE_PATTERN.test(entry.keyword);

export const isTerminalLootTarget = (entry: CommandActionTargetEntry, tileId: 'loot' | 'take'): boolean => {
    if (entry.scope !== 'room' || entry.group !== 'objects' || entry.category === 'cat-exit' || entry.id === 'command-panel-room') return false;
    const corpse = entry.category === 'cat-corpse' || /\bcorpse\b/i.test(entry.label) || /\bcorpse\b/i.test(entry.keyword);
    return tileId === 'loot' ? corpse : true;
};

const findPrimary = (tile: MobileTerminalTile | undefined, fallbackVerb?: string): CustomButton | null => {
    if (!tile || (tile.id === 'skills' && !tile.button.command)) return null;
    return (fallbackVerb ? tile.commands.find(c => c.command.toLowerCase().startsWith(fallbackVerb)) : undefined)
        || tile.commands.find(c => c.command === tile.button.command)
        || tile.commands[0]
        || null;
};

export const formatSuggestedCmdSubtitle = (
    cmd: CustomButton | null | undefined,
    target?: CommandActionTargetEntry,
): string => {
    if (!cmd) return '—';
    if (cmd.id === 'mobile-terminal-get-from') return target ? `loot valuables ${getMobileTileTargetToken(target)}` : 'loot valuables';
    if (cmd.id === 'mobile-terminal-loot-all') return target ? `loot all ${getMobileTileTargetToken(target)}` : 'loot all';
    if (cmd.id === 'mobile-terminal-examine-corpse') return 'examine corpse';
    if (cmd.id === 'mobile-terminal-sell-mount') return 'sell mount loot';
    const base = getTerminalCommandShortLabel(cmd).toLowerCase();
    if (!target || target.id === 'command-panel-room') return base;
    const token = getMobileTileTargetToken(target);
    return token ? `${base} ${token}` : base;
};

// --- Live Condition- & Room-Driven Suggested Tile Builder ---
export const buildSuggestedTerminalTiles = ({
    tiles,
    entries,
    inCombat,
    currentTarget,
    atShop,
    atPractice,
    atInn = false,
    atSeekRivendell = false,
    canCamp = false,
    hasRoomFire = false,
    hasRoomWater = false,
    fluidContainerFallback,
    cookableWord,
    hasPanInLines = false,
    groupCount,
    isHungry = false,
    isThirsty = false,
    hasFood = false,
    hasDrink = false,
    hasGroundFood = false,
    hasRoomDrink = false,
    isRiding = false,
    hurt = false,
    tired = false,
    wounded = false,
    recentReply,
    followInvitation,
    armourExpired = false,
    hiddenPresence = false,
    recentDeathInRoom = false,
    groupHealNeeded = false,
    groupHealTarget,
    groupMovesNeeded = false,
    groupMovesTarget,
    conditions = [],
    isOrc = false,
}: {
    tiles: MobileTerminalTile[];
    entries: CommandActionTargetEntry[];
    inCombat: boolean;
    currentTarget?: string | null;
    atShop: boolean;
    atPractice: boolean;
    atInn?: boolean;
    atSeekRivendell?: boolean;
    canCamp?: boolean;
    hasRoomFire?: boolean;
    hasRoomWater?: boolean;
    fluidContainerFallback?: string;
    cookableWord?: 'meat' | 'dough';
    hasPanInLines?: boolean;
    groupCount: number;
    isHungry?: boolean;
    isThirsty?: boolean;
    hasFood?: boolean;
    hasDrink?: boolean;
    hasGroundFood?: boolean;
    hasRoomDrink?: boolean;
    isRiding?: boolean;
    hurt?: boolean;
    tired?: boolean;
    wounded?: boolean;
    recentReply?: { command: string; target: string | null } | null;
    followInvitation?: string | null;
    armourExpired?: boolean;
    hiddenPresence?: boolean;
    recentDeathInRoom?: boolean;
    groupHealNeeded?: boolean;
    groupHealTarget?: CommandActionTargetEntry;
    groupMovesNeeded?: boolean;
    groupMovesTarget?: CommandActionTargetEntry;
    conditions?: string[];
    isOrc?: boolean;
}): SuggestedTerminalTile[] => {
    const byId = new Map(tiles.map(t => [t.id, t]));
    const out: SuggestedTerminalTile[] = [];
    const pushTile = (
        tile: MobileTerminalTile | undefined,
        opts: { key: string; label?: string; accent?: string; cmd?: CustomButton | null; target?: CommandActionTargetEntry },
    ) => {
        if (!tile) return;
        const cmd = opts.cmd || findPrimary(tile);
        if (!cmd) return;
        out.push({
            ...tile,
            suggestedKey: opts.key,
            suggestedLabel: opts.label || tile.label,
            suggestedAccent: (tile.id === 'skills' || tile.id === 'spells') ? getTerminalAbilityGroup(cmd).color : opts.accent || tile.accent,
            suggestedCommand: cmd,
            suggestedTarget: opts.target,
        });
    };

    const roomNpcs = entries.filter(e => e.group === 'npcs' && e.scope === 'room');
    const mountInRoom = entries.find(e => e.scope === 'room' && e.group !== 'inventory' && e.group !== 'worn' && e.category !== 'cat-exit' && isMountEntry(e));
    const explicitTarget = getCommandTreeCurrentTarget(entries, currentTarget);
    const activeEnemy = explicitTarget
        || roomNpcs.find(n => !isMountEntry(n) && !isFixtureEntry(n))
        || roomNpcs.find(n => !isFixtureEntry(n))
        || mountInRoom;

    const corpse = entries.find(e => isTerminalLootTarget(e, 'loot'));

    if (recentReply) {
        const command = `${recentReply.command}${recentReply.target ? ` ${recentReply.target}` : ''}`;
        pushTile(byId.get('chat'), { key: 'sug-reply', label: 'Reply', cmd: createButton({ id: 'mobile-terminal-reply', label: command, command, setId: 'trait-communication', color: '#38bdf8' }) });
    }
    if (followInvitation) {
        const invitedName = followInvitation.trim().toLowerCase();
        const invited = entries.find(entry => entry.scope === 'room' && (entry.group === 'players' || entry.group === 'npcs')
            && [entry.label, entry.context, entry.keyword].some(value => value?.trim().toLowerCase() === invitedName))
            || entries.find(entry => entry.scope === 'room' && (entry.group === 'players' || entry.group === 'npcs')
                && invitedName.startsWith(`${entry.keyword.trim().toLowerCase()} `));
        const follow = byId.get('group')?.commands.find(command => /^follow(?:\s|$)/i.test(command.command)) || FOLLOW_BUTTON;
        if (invited) pushTile(byId.get('group'), { key:'sug-follow-invitation', label:'Follow', cmd:follow, target:invited });
    }
    if (hiddenPresence) pushTile(byId.get('room') || byId.get('use'), { key:'sug-reveal', label:'Reveal', cmd:REVEAL_BUTTON });

    // Always anchor Skills & Spells at the top for fixed muscle memory
    const skills = byId.get('skills');
    const spells = byId.get('spells');
    const localTarget = explicitTarget && entries.find(entry => entry.id === explicitTarget.id && entry.scope === 'room'
        && (entry.group === 'npcs' || entry.group === 'players'));
    const controlTarget = localTarget || roomNpcs.find(entry => !isMountEntry(entry) && !isFixtureEntry(entry)) || roomNpcs[0];
    const controlSpells = spells?.commands.filter(command => CONTROL_SPELL_ORDER.includes(getTerminalCommandShortLabel(command).toLowerCase()))
        .slice().sort((a, b) => CONTROL_SPELL_ORDER.indexOf(getTerminalCommandShortLabel(a).toLowerCase()) - CONTROL_SPELL_ORDER.indexOf(getTerminalCommandShortLabel(b).toLowerCase())) || [];
    const controlCommands = [...controlSpells.slice(0, 8), FOLLOWERS_BUTTON];
    const controlTile = spells || skills;
    if (controlTile && controlTarget && controlCommands.length) {
        const [primary, ...others] = controlCommands;
        const swipes = Object.fromEntries(others.slice(0, CONTROL_SWIPES.length).map((command, index) => [CONTROL_SWIPES[index], command.command]));
        pushTile({ ...controlTile, commands: controlCommands, button: { ...controlTile.button, command: primary.command, swipeCommands: swipes } },
            { key: 'sug-control', label: 'Control', accent: '#c084fc', cmd: primary, target: controlTarget });
    }
    const named = (tile: MobileTerminalTile | undefined, names: string[]) => names.flatMap(name => (tile?.commands || []).filter(command => getTerminalCommandShortLabel(command).toLowerCase() === name))[0];
    const heal = hurt || groupHealNeeded ? named(spells, ['cure light', 'cure serious', 'cure critic', 'cure critical', 'heal']) : undefined;
    const self = { id: 'command-panel-self', label: 'Self', keyword: 'self', context: 'self', category: 'cat-ally', group: 'players', scope: 'self' } as CommandActionTargetEntry;
    if (heal) pushTile(spells, { key: 'sug-heal', label: 'Heal', cmd: heal, target: hurt ? self : groupHealTarget });
    const brisk = tired || groupMovesNeeded ? named(spells, ['breath of briskness']) : undefined;
    if (brisk) pushTile(spells, { key: 'sug-moves', label: 'Buff', accent: '#7dd3fc', cmd: brisk, target: tired ? self : groupMovesTarget });
    const armour = armourExpired ? named(spells, ['armour', 'armor']) : undefined;
    if (armour) pushTile(spells, { key: 'sug-armour', label: 'Buff', accent: '#7dd3fc', cmd: armour });
    if (inCombat) {
        const damage = spells?.commands.find(command => command.command === spells.button.command && getTerminalAbilityGroup(command).id === 'damage');
        if (damage) pushTile(spells, { key: 'sug-damage', label: 'Damage', accent: '#f87171', cmd: damage, target: activeEnemy });
    } else {
        const bandage = wounded ? named(skills, ['bandage']) : undefined;
        const conditionText = conditions.join(' ').toLowerCase();
        const remedy = /\b(poison|poisoned)\b/.test(conditionText) ? named(spells, ['remove poison'])
            : /\b(blind|blindness|blinded)\b/.test(conditionText) ? named(spells, ['cure blindness'])
            : /\b(disease|diseased)\b/.test(conditionText) ? named(spells, ['cure disease']) : undefined;
        if (remedy) pushTile(spells, { key: 'sug-remedy', label: 'Cure', cmd: remedy, target: self });
        if (bandage) pushTile(skills, { key: 'sug-bandage', label: 'Bandage', cmd: bandage, target: self });
        const foodSpell = isHungry ? named(spells, ['create food']) : undefined;
        const waterSpell = isThirsty ? named(spells, ['create water']) : undefined;
        if (foodSpell) pushTile(spells, { key: 'sug-create-food', label: 'Food', cmd: foodSpell });
        if (waterSpell) pushTile(spells, { key: 'sug-create-water', label: 'Water', cmd: waterSpell });
    }

    // Nearby food and water are opportunities; carried supplies follow needs.
    if (isHungry || isThirsty || hasGroundFood || hasRoomDrink) {
        const foodTile = byId.get('food');
        const preferDrink = (hasRoomDrink || isThirsty) && !hasGroundFood && (!isHungry || !hasFood);
        const eat = foodTile?.commands.find(command => /^eat(?:\s|$)/i.test(command.command.trim())) || EAT_BUTTON;
        const drink = foodTile?.commands.find(command => /^drink(?:\s|$)/i.test(command.command.trim())) || DRINK_BUTTON;
        if (foodTile) pushTile({ ...foodTile, commands: [eat, drink] }, { key: 'sug-food', label: 'Food', cmd: preferDrink ? drink : eat });
    }
    const cookable = entries.find(e => e.group === 'inventory'
        && /\braw\b.*\b(meat|dough)\b|\b(meat|dough)\b.*\braw\b/i.test(`${e.label} ${e.keyword}`));
    const hasPan = hasPanInLines || entries.some(e => (e.group === 'inventory' || e.group === 'worn') && /\bpan\b/i.test(`${e.label} ${e.keyword}`));
    const hasFire = hasRoomFire || entries.some(e => e.scope === 'room' && /\b(fire|campfire|hearth|fireplace|brazier|bonfire)\b/i.test(`${e.label} ${e.keyword}`));
    const resolvedCookWord = cookable ? (/\bdough\b/i.test(`${cookable.label} ${cookable.keyword}`) ? 'dough' : 'meat') : cookableWord;
    if (!inCombat && resolvedCookWord && hasPan && hasFire) {
        const cookCmd = `cook ${resolvedCookWord}`;
        pushTile(byId.get('food') || byId.get('use'), { key: 'sug-cook', label: 'Cook', accent: '#fb923c', cmd: { ...COOK_BUTTON, label: cookCmd, command: cookCmd } });
    }
    const waterSourceEntry = entries.find(e => e.scope === 'room' && WATER_SOURCE_PATTERN.test(`${e.label} ${e.keyword}`));
    const waterSource = waterSourceEntry ? getMobileTileTargetToken(waterSourceEntry) : hasRoomWater ? 'water' : '';
    const fluidContainer = entries.find(e => (e.group === 'inventory' || e.group === 'worn') && FLUID_CONTAINER_PATTERN.test(`${e.label} ${e.keyword}`));
    const fluidToken = fluidContainer ? getMobileTileTargetToken(fluidContainer) : fluidContainerFallback;
    if (!inCombat && waterSource && fluidToken) {
        const pourCmd = `pour ${waterSource} ${fluidToken}`;
        pushTile(byId.get('food') || byId.get('use'), { key: 'sug-fill-water', label: 'Fill', accent: '#38bdf8', cmd: { ...FILL_WATER_BUTTON, label: pourCmd, command: pourCmd } });
    }

    if (inCombat) pushTile(byId.get('fight'), { key: 'sug-fight', target: activeEnemy });
    if (!inCombat) {
        if (atSeekRivendell) {
            pushTile(byId.get('info') || byId.get('room'), { key: 'sug-seek-rivendell', label: 'Seek', accent: '#69b68f', cmd: SEEK_RIVENDELL_BUTTON });
        }
        if (atInn) {
            const rentTile = byId.get('rent');
            pushTile(rentTile || byId.get('info') || byId.get('room'), rentTile ? { key: 'sug-rent' } : { key: 'sug-rent', label: 'Rent', accent: '#f59e0b', cmd: RENT_BUTTON });
        }
        if (atShop) {
            const inventoryTile = byId.get('inventory');
            pushTile(inventoryTile ? { ...inventoryTile, label: 'Sell', commands: SELL_PREDICTION_COMMANDS } : byId.get('room'),
                { key: 'sug-sell-mount', label: 'Sell', accent: '#eab308', cmd: SELL_MOUNT_BUTTON });
        }
    }
    const doors = entries.filter(entry => entry.category === 'cat-exit' && entry.hasDoor === true && entry.scope === 'room');
    if (doors.length) {
        const tile = byId.get('doors');
        const target = doors.find(entry => entry.isClosed) || doors[0];
        const action = target.isLocked ? 'unlock' : target.isClosed ? 'open' : 'close';
        const command = tile?.commands.find(entry => new RegExp(`^${action}(?:\\s|$)`, 'i').test(entry.command.trim()));
        if (command) pushTile(tile, { key: 'sug-doors', label: 'Door', cmd: command, target });
    }
    const scavenge = byId.get('loot');
    const forage = scavenge?.commands.find(command => /^forage\b/i.test(command.command));
    if (corpse && scavenge) {
        const target = { ...corpse, context: 'corpse', keyword: 'corpse', parentNoun: undefined };
        const commands = isOrc ? [BUTCHER_CORPSE_BUTTON, DRAIN_CORPSE_BUTTON] : [BUTCHER_CORPSE_BUTTON];
        pushTile({ ...scavenge, commands }, { key: 'sug-corpse', label: 'Corpse', cmd: BUTCHER_CORPSE_BUTTON, target });
    } else if (!inCombat && forage && scavenge) pushTile(scavenge, { key: 'sug-loot', label: 'Forage', cmd: forage });
    const mountTile = byId.get('mount');
    const mountCmd = isRiding
        ? LEAD_BUTTON
        : mountTile?.commands.find(command => /^ride\b/i.test(command.command));
    if (mountTile) {
        const center = mountCmd || (isRiding ? LEAD_BUTTON : RIDE_BUTTON);
        const tile = mountTile.commands.some(command => command.command === center.command) ? mountTile : {...mountTile, commands:[...mountTile.commands, center]};
        pushTile(tile, {key:'sug-mount', label:'Mount', accent:'#44ff70', cmd:center});
    }
    if (!inCombat && activeEnemy) {
        pushTile(byId.get('fight'), { key: 'sug-fight', target: activeEnemy });
    }
    const roomLootObjects = entries.filter(entry =>
        isTerminalLootTarget(entry, 'take') && !isTerminalLootTarget(entry, 'loot') && !isFixtureEntry(entry)
    );
    const takeTile = byId.get('take');
    if (takeTile && (corpse || recentDeathInRoom)) {
        const commands = takeTile.commands.some(c => c.id === EXAMINE_CORPSE_BUTTON.id)
            ? takeTile.commands
            : [EXAMINE_CORPSE_BUTTON, ...takeTile.commands];
        pushTile({ ...takeTile, commands }, { key: 'sug-take', label: 'Loot', cmd: EXAMINE_CORPSE_BUTTON });
    } else if (takeTile && roomLootObjects.length === 1) {
        const getCmd = takeTile.commands.find(c => /^get(?:\s|$)/i.test(c.command.trim()) && c.id !== MOBILE_TERMINAL_TAKE_ALL.id) || GET_OBJECT_BUTTON;
        pushTile(takeTile, { key: 'sug-take', label: 'Loot', cmd: getCmd, target: roomLootObjects[0] });
    } else if (takeTile && roomLootObjects.length > 1) {
        const takeCommands = getMobileTakeAllCommands(entries).join('; ') || MOBILE_TERMINAL_TAKE_ALL.command;
        const takeSweep = {
            ...MOBILE_TERMINAL_TAKE_ALL,
            label: takeCommands,
            command: takeCommands,
        };
        pushTile(takeTile, { key: 'sug-take', label: 'Loot', cmd: takeSweep });
    }
    if (inCombat) return out;

    // --- Other room opportunities ---
    if (canCamp) {
        pushTile(byId.get('use') || byId.get('room'), { key: 'sug-camp', label: 'Camp', accent: '#f59e0b', cmd: CAMP_BUTTON });
    }
    const crushable = entries.find(e => e.group === 'inventory'
        && CRUSHABLE_HERB_PATTERN.test(`${e.label} ${e.keyword}`)
        && !/\bcrushed\b/i.test(`${e.label} ${e.keyword}`));
    if (crushable) {
        pushTile(byId.get('use') || byId.get('food'), { key: 'sug-crush', label: 'Crush', accent: '#86efac', cmd: CRUSH_BUTTON, target: crushable });
    }

    return out;
};
