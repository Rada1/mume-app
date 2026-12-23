/** @file mobileTerminalFixedTiles.ts - Stable core actions with contextual defaults. */
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from '../hooks/useMobileTerminalDeck';
import type { SuggestedTerminalTile } from './mobileTerminalSuggested';
import { createButton } from './buttonFactory';
import { getTerminalAbilityGroup } from './mobileTerminalVerbGroups';
import { MOBILE_TERMINAL_DIRECTIONS } from './mobileTerminalDeck';
import { getCommandTreeCurrentTarget } from './commandTreeCurrentTarget';

// --- Fixed core deck ---
export const CORE_SUGGESTED_TILE_KEYS = new Set([
    'sug-heal', 'sug-damage', 'sug-fight', 'sug-moves', 'sug-armour', 'sug-control', 'sug-mount',
]);
const empty = (group: string) => createButton({ id: `mobile-empty-${group}`, label: '', command: '', setId: 'Mage' });
const followers = createButton({ id: 'mobile-terminal-command-followers', label: 'Command', command: 'order followers', setId: 'rangerskilllist', actionType: 'modifier' });

export const buildFixedTerminalTiles = (tiles: MobileTerminalTile[], suggestions: SuggestedTerminalTile[], entries: CommandActionTargetEntry[], currentTarget?: string | null, awaitingAbilities = false): SuggestedTerminalTile[] => {
    const get = (id: string) => tiles.find(tile => tile.id === id);
    const byKey = (key: string) => suggestions.find(tile => tile.suggestedKey === key);
    const enemy = getCommandTreeCurrentTarget(entries, currentTarget);
    const abilities = ['spells', 'skills'].flatMap(id => get(id)?.commands || []);
    const ability = (group: string, label: string, preferred?: SuggestedTerminalTile): SuggestedTerminalTile | null => {
        const commands = abilities.filter(command => getTerminalAbilityGroup(command).id === group);
        if (group === 'control' && !commands.some(command => /^(?:command|order followers)$/i.test(command.command.trim()))) commands.push(followers);
        if (!commands.length && !awaitingAbilities && group !== 'damage') return null;
        const fallback = group === 'damage'
            ? createButton({ id: 'mobile-terminal-damage-fallback', label: 'Hit', command: 'hit', setId: 'Combat action' })
            : empty(group);
        const preferredCommand = preferred?.suggestedCommand;
        const cmd = (preferredCommand && commands.find(command => command.command === preferredCommand.command)) || commands[0] || fallback;
        const base = get(cmd === commands.find(item => item.command === cmd.command) && get('skills')?.commands.includes(cmd) ? 'skills' : 'spells') || get('skills');
        if (!base) return null;
        const swipes = Object.fromEntries(commands.slice(0, 8).map((item, index) => [MOBILE_TERMINAL_DIRECTIONS[index], item.command])) as Partial<Record<SwipeDirection, string>>;
        const target = group === 'control' || group === 'damage' ? enemy || undefined : undefined;
        return { ...base, commands, button: { ...base.button, command: cmd.command, swipeCommands: swipes }, suggestedKey: `fixed-${group}`,
            suggestedLabel: label, suggestedAccent: group === 'damage' ? '#f87171' : getTerminalAbilityGroup(commands[0] || createButton({ id: group, label: group === 'buffs' ? 'armour' : group === 'blink' ? 'teleport' : group, command: '', setId: 'Mage' })).color,
            suggestedCommand: cmd, suggestedTarget: target };
    };
    const standard = (id: string, key: string, label: string, target?: CommandActionTargetEntry): SuggestedTerminalTile | null => {
        const tile = get(id); if (!tile) return null;
        const context = byKey(key);
        const commands = context?.commands?.length ? context.commands : tile.commands;
        const cmd = context?.suggestedCommand || commands.find(item => item.command === tile.button.command) || commands[0] || empty(id);
        const swipes = { ...tile.button.swipeCommands };
        const preferred = commands.find(item => item.command.trim().split(/\s+/)[0].toLowerCase() === tile.preferred);
        if (preferred && !Object.values(swipes).includes(preferred.command)) {
            const slot = MOBILE_TERMINAL_DIRECTIONS.find(direction => !swipes[direction]) || MOBILE_TERMINAL_DIRECTIONS[MOBILE_TERMINAL_DIRECTIONS.length - 1];
            swipes[slot] = preferred.command;
        }
        return { ...tile, commands, button: { ...tile.button, swipeCommands: swipes }, suggestedKey: `fixed-${id}`, suggestedLabel: label, suggestedAccent: tile.accent, suggestedCommand: cmd, suggestedTarget: target };
    };
    const core = [standard('fight', 'sug-fight', 'Attack', enemy || undefined), ability('damage', 'Damage', byKey('sug-damage')),
        ability('control', 'Control', byKey('sug-control')), standard('use', 'sug-use', 'Use')];
    if (awaitingAbilities) return core.filter((tile): tile is SuggestedTerminalTile => Boolean(tile));
    return [...core,
        ability('heal', 'Health', byKey('sug-heal')), ability('buffs', 'Buff', byKey('sug-moves') || byKey('sug-armour')),
        ability('blink', 'Portkeys'), standard('protect', 'sug-protect', 'Protect'), standard('mount', 'sug-mount', 'Mount')]
        .filter((tile): tile is SuggestedTerminalTile => Boolean(tile));
};
