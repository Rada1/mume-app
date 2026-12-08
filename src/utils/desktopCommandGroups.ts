/** @file desktopCommandGroups.ts — Six intent-based desktop command groups and syntax helpers. */
import type { CustomButton } from '../types';
import { MOBILE_COMMAND_TILES, tileContainsCommand } from './mobileCommandTiles';
import { getCommandTreeSection } from './commandTreeSections';
import { isCommandTreeShopAction } from './commandTreeShop';
import { isCommandTreeSocial } from './commandTreeSocial';
import { DESKTOP_SOCIAL_COMMANDS } from './desktopSocialCommands';

// --- Group Definitions ---
export type DesktopCommandGroupId = 'combat' | 'skills' | 'world' | 'items' | 'info' | 'social';

export interface DesktopCommandGroupDef {
    readonly id: DesktopCommandGroupId;
    readonly label: string;
    readonly tileIds: ReadonlyArray<string>;
}

export const DESKTOP_COMMAND_GROUPS: ReadonlyArray<DesktopCommandGroupDef> = [
    { id: 'combat', label: 'Combat', tileIds: ['combat'] },
    { id: 'skills', label: 'Skills', tileIds: ['mage', 'cleric', 'thief', 'ranger'] },
    { id: 'world', label: 'World', tileIds: ['observe', 'interact', 'mounts'] },
    { id: 'items', label: 'Items', tileIds: ['gear', 'consume'] },
    { id: 'info', label: 'Info', tileIds: ['information'] },
    { id: 'social', label: 'Social', tileIds: ['social'] },
];

export interface DesktopCommandSubgroup {
    readonly id: string;
    readonly label: string;
    readonly commands: CustomButton[];
}

// --- Command Collection ---
const TILE_BY_ID = new Map(MOBILE_COMMAND_TILES.map(tile => [tile.id, tile]));

export const formatDesktopCommandSyntax = (command: string): string =>
    command
        .trim()
        .replace(/%n(?:\|[a-z]+)?/gi, '<target>')
        .replace(/\$1/g, '<target>')
        .replace(/%p/gi, '<container>')
        .replace(/\s+/g, ' ');

export const getDesktopCommandGroupSubgroups = (
    groupId: DesktopCommandGroupId,
    grouped: ReadonlyArray<{ readonly buttons: CustomButton[] }>,
    atShop: boolean
): DesktopCommandSubgroup[] => {
    const def = DESKTOP_COMMAND_GROUPS.find(entry => entry.id === groupId);
    if (!def) return [];
    if (groupId === 'social') {
        const socialButtons = grouped[4]?.buttons ?? [];
        const seen = new Set<string>();
        const merged = [...DESKTOP_SOCIAL_COMMANDS, ...socialButtons].filter(button => {
            if (seen.has(button.command)) return false;
            seen.add(button.command);
            return true;
        });
        merged.sort((a, b) => Number(isCommandTreeSocial(b)) - Number(isCommandTreeSocial(a)));
        return merged.length ? [{ id: 'social', label: 'Social', commands: merged }] : [];
    }

    const subgroups: DesktopCommandSubgroup[] = [];
    const globalSeen = new Set<string>();

    if (groupId === 'world' && atShop) {
        const shopButtons = (grouped[3]?.buttons ?? []).filter(button => {
            if (!isCommandTreeShopAction(button) || globalSeen.has(button.command)) return false;
            globalSeen.add(button.command);
            return true;
        });
        if (shopButtons.length) subgroups.push({ id: 'shop', label: 'Shop', commands: shopButtons });
    }

    for (const tileId of def.tileIds) {
        const tile = TILE_BY_ID.get(tileId);
        if (!tile) continue;
        const indices = tile.id === 'interact' ? [...tile.groups, 1] : tile.groups;
        const commands = indices
            .flatMap(index => grouped[index]?.buttons ?? [])
            .filter(button => {
                if (globalSeen.has(button.command)) return false;
                const match = tileContainsCommand(tile, button)
                    || (tile.id === 'interact' && getCommandTreeSection(button) === 'Doors');
                if (!match) return false;
                globalSeen.add(button.command);
                return true;
            });
        if (commands.length) {
            subgroups.push({ id: tile.id, label: tile.label, commands });
        }
    }

    return subgroups;
};

export const getAllDesktopCommands = (
    grouped: ReadonlyArray<{ readonly buttons: CustomButton[] }>,
    atShop: boolean
): CustomButton[] => {
    const seen = new Set<string>();
    const result: CustomButton[] = [];
    for (const def of DESKTOP_COMMAND_GROUPS) {
        for (const sub of getDesktopCommandGroupSubgroups(def.id, grouped, atShop)) {
            for (const cmd of sub.commands) {
                if (seen.has(cmd.command)) continue;
                seen.add(cmd.command);
                result.push(cmd);
            }
        }
    }
    return result;
};
