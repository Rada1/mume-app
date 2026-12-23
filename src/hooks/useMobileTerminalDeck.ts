/** @file useMobileTerminalDeck.ts — Live 12-tile mobile retro terminal deck model, targets, and execution. */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type React from 'react';
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { useCommandTree } from './useCommandTree';
import type { useCommandTreeController } from './useCommandTreeController';
import {
    MOBILE_TERMINAL_GET_FROM_BUTTON, MOBILE_TERMINAL_MOUNT_FALLBACKS, MOBILE_TERMINAL_TILES, MOBILE_TERMINAL_ALL_FAMILIES, MOBILE_TERMINAL_LOOT_ALL, MOBILE_TERMINAL_TAKE_ALL, MOBILE_TERMINAL_RENT_COMMANDS, createMobileTerminalTileButton,
    getFallbackSocialCommands, terminalTileContainsCommand, type TerminalTileId, type TerminalTileSpec,
} from '../utils/mobileTerminalDeck';
import { useMobileCommandTilesStore } from '../stores/useMobileCommandTilesStore';
import { getCommandTreeSection } from '../utils/commandTreeSections';
import { completeMobileTileBindings, hasMobileTileArrangement } from '../utils/mobileTileAssignments';
import { executeUntargetedTransferCommand, getDefaultCommandTarget } from './commandDefaultTarget';
import { useCommandTreeAutomaticTarget } from './useCommandTreeAutomaticTarget';
import { isCommandTreeTransfer } from '../utils/commandTreeTransfer';
import { isCommandTreeObservation } from '../utils/commandTreeObservation';
import { isCommandTreePracticeAction } from '../utils/commandTreePractice';
import { getCommandTreeSearchTargets, isCommandTreeSearchAction } from '../utils/commandTreeSearch';
import { isCommandTreeOffensiveTargetAction } from '../utils/commandTreeCurrentTarget';
import { isMobileCommandTargetless } from '../utils/mobileCommandTiles';
import { usePanelData } from './usePanelData';
import { useGearPanelData } from './useGearPanelData';
import { getGroupMemberHits, getGroupMemberName } from '../utils/groupMemberStatus';
import { executeCommandPanelInput } from './executeCommandPanelInput';
import { getContainerTargetSuggestions } from '../objects/gearTargetSuggestions';
import { buildSuggestedTerminalTiles, isTerminalLootTarget } from '../utils/mobileTerminalSuggested';
import { useRoomRentService } from './useRoomRentService';
import { useRoomSeekRivendell } from './useRoomSeekRivendell';
import { useRoomDrinkWater } from './useRoomDrinkWater';
import { useRoomStore } from '../stores/useRoomStore';
import { useVitalsStore } from '../stores/useVitalsStore';
import { useCombatStore } from '../stores/useCombatStore';
import { getPracticeClassKey } from '../utils/practiceClassCatalog';
import { getTerminalAbilityGroup } from '../utils/mobileTerminalVerbGroups';
import { fillTerminalAbilityDirections } from '../utils/terminalAbilityDefaults';
import { useAdaptiveTerminalAbilities } from './useAdaptiveTerminalAbilities';
import { getOnlineCommunicationTargets } from '../utils/commandCommunication';
import { createButton } from '../utils/buttonFactory';
import { useRecentTerminalReply } from './useRecentTerminalReply';
import { useRecentFollowInvitation } from './useRecentFollowInvitation';
import { useRecentArmourExpiry } from './useRecentArmourExpiry';
import { useHiddenPresencePrediction } from './useHiddenPresencePrediction';
import { useRecentRoomDeathPrediction } from './useRecentRoomDeathPrediction';
import { getHurtGroupHealing } from '../utils/terminalGroupHealing';
import { getTiredGroupMoves } from '../utils/terminalGroupMoves';
import { buildFixedTerminalTiles } from '../utils/mobileTerminalFixedTiles';
import { isFollowersCommandAction, useTacticalCommandPrefixStore } from '../stores/useTacticalCommandPrefixStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { getMobileTerminalMagicKeys } from '../utils/mobileTerminalMagicKeys';
import { getMagicKeysForSpell, parseKeyedSpellCommand } from '../utils/magicKeyUtils';
import { CUSTOM_LOCATE_LIFE_TARGET, getLocateLifeTargets, isLocateLifeCommand, isRemotePlayerSpellCommand } from '../utils/locateLifeTargets';
import { useInputStore } from '../stores/useInputStore';
import { focusVisibleCommandInput } from '../utils/focusVisibleCommandInput';
import { getProtectTileCommands } from '../utils/mobileTerminalProtect';
import { getMobileTileTargetToken } from '../utils/mobileTileTargetToken';
import { useTerminalDeckEditorStore } from '../stores/useTerminalDeckEditorStore';
import { applyTerminalBinding, getEditableTerminalTiles, resolveTerminalDeckSlots } from '../utils/terminalDeckEditor';
import { useScavengeLootSlotStore } from '../stores/useScavengeLootSlotStore';
import { getMobileTakeAllCommands } from '../utils/mobileTakeAll';
import { isDoorPresenceSpellCommand } from '../utils/doorCommandUtils';

export interface MobileTerminalTile extends TerminalTileSpec {
    commands: CustomButton[];
    button: CustomButton;
    centerTarget?: CommandActionTargetEntry;
    pickerFromPrediction?: boolean;
}

const SELF_ENTRY: CommandActionTargetEntry = {
    id: 'command-panel-self', label: 'Self', keyword: 'self', context: 'self', category: 'cat-ally', group: 'players', scope: 'self',
};
const GROUP_TELL_TARGET: CommandActionTargetEntry = {
    id: 'command-chat-group', label: 'Group', keyword: 'group', context: 'group',
    category: 'cat-ally-remote', group: 'group', scope: 'remote',
};
const ROOM_ENTRY: CommandActionTargetEntry = {
    id: 'command-panel-room', label: 'Room', keyword: 'room', context: 'room', category: 'cat-room', group: 'objects', scope: 'room',
};
const GROUP_ACTIONS = [
    createButton({ id: 'mobile-group-add', label: 'Add', command: 'group %n add', setId: 'Group' }),
    createButton({ id: 'mobile-group-remove', label: 'Remove', command: 'group %n remove', setId: 'Group' }),
    createButton({ id: 'mobile-group-transfer', label: 'Transfer', command: 'group %n transfer', setId: 'Group' }),
];

const sameBindings = (a: CustomButton, b: CustomButton): boolean => {
    if (a.command !== b.command) return false;
    const as = a.swipeCommands || {};
    const bs = b.swipeCommands || {};
    const aKeys = Object.keys(as);
    const bKeys = Object.keys(bs);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
        if ((as as Record<string, string | undefined>)[key] !== (bs as Record<string, string | undefined>)[key]) {
            return false;
        }
    }
    return true;
};

// --- Hook Section ---
export const useMobileTerminalDeck = (
    controller: ReturnType<typeof useCommandTreeController>,
    tree: ReturnType<typeof useCommandTree>,
    openTileId: TerminalTileId | null,
) => {
    const character = controller.game.characterName?.toLowerCase() || 'guest';
    const automaticTarget = useCommandTreeAutomaticTarget();
    const teleportTargets = useSettingsStore(state => state.teleportTargets);
    const hasRescue = (controller.game.abilities?.rescue || 0) > 0
        || Boolean(controller.game.practice?.practiceData?.skills.some(skill => skill.name.trim().toLowerCase() === 'rescue' && skill.proficiency > 0));
    const characters = useMobileCommandTilesStore(state => state.characters);
    const customized = useMobileCommandTilesStore(state => state.customized);
    const abilityDefaultsUpdated = useMobileCommandTilesStore(state => state.abilityDefaultsUpdated);
    const lastActions = useMobileCommandTilesStore(state => state.lastActions);
    const markAbilityDefaultsUpdated = useMobileCommandTilesStore(state => state.markAbilityDefaultsUpdated);
    const update = useMobileCommandTilesStore(state => state.update);
    const arrange = useMobileCommandTilesStore(state => state.arrange);
    const recordLastAction = useMobileCommandTilesStore(state => state.recordLastAction);
    const clearLastAction = useMobileCommandTilesStore(state => state.clearLastAction);
    const panelData = usePanelData();
    const recentReply = useRecentTerminalReply();
    const followInvitation = useRecentFollowInvitation();
    const armourExpired = useRecentArmourExpiry();
    const hiddenPresence = useHiddenPresencePrediction();
    const recentDeathInRoom = useRecentRoomDeathPrediction();
    const abilitySyncStatus = panelData.status.skills;
    const syncAbilitiesIfNeeded = useCallback((): boolean => {
        if (abilitySyncStatus === 'ready') return false;
        panelData.request('skills');
        return true;
    }, [abilitySyncStatus, panelData.request]);
    const needsGear = openTileId === 'equipped' || openTileId === 'inventory' || openTileId === 'food' || openTileId === 'room' || openTileId === 'use';
    const selfMember = controller.vitals.groupMembers?.find(m => m.type === 'you' || getGroupMemberName(m).toLowerCase() === character);
    const isHungry = useVitalsStore(s => Boolean(s.conditions?.hungry)) || Boolean(selfMember?.hungry);
    const isThirsty = useVitalsStore(s => Boolean(s.conditions?.thirsty)) || Boolean(selfMember?.thirsty);
    useGearPanelData(needsGear, needsGear || isHungry || isThirsty);

    const membership = useRef(new WeakMap<CustomButton, TerminalTileId[]>());
    const families = useMemo(() => {
        const commandsByTile = new Map(MOBILE_TERMINAL_ALL_FAMILIES.map(tile => [tile.id, [] as CustomButton[]]));
        const seenByTile = new Map(MOBILE_TERMINAL_ALL_FAMILIES.map(tile => [tile.id, new Set<string>()]));
        const groups = [...new Set(MOBILE_TERMINAL_ALL_FAMILIES.flatMap(tile => tile.groups))].sort((a, b) => a - b);

        for (const index of groups) {
            const groupButtons = tree.grouped[index]?.buttons || [];
            for (const button of groupButtons) {
                let ids = membership.current.get(button);
                if (!ids) {
                    const section = tree.sectionFor?.(button) ?? getCommandTreeSection(button);
                    ids = MOBILE_TERMINAL_ALL_FAMILIES
                        .filter(tile => terminalTileContainsCommand(tile, button, section))
                        .map(tile => tile.id);
                    membership.current.set(button, ids);
                }
                for (const id of ids) {
                    const tile = MOBILE_TERMINAL_ALL_FAMILIES.find(entry => entry.id === id);
                    if (!tile || !tile.groups.includes(index)) continue;
                    const seen = seenByTile.get(id)!;
                    if (seen.has(button.command)) continue;
                    seen.add(button.command);
                    commandsByTile.get(id)!.push(button);
                }
            }
        }

        return MOBILE_TERMINAL_ALL_FAMILIES.map(tile => {
            let commands = commandsByTile.get(tile.id) || [];
            if (tile.id === 'protect') commands = getProtectTileCommands(controller.menuButtons, hasRescue);
            if (tile.id === 'use') {
                const seen = new Set<string>();
                commands = controller.menuButtons.filter(button => {
                    if (!terminalTileContainsCommand(tile, button) || seen.has(button.command)) return false;
                    seen.add(button.command);
                    return true;
                });
            }
            if (tile.id === 'rent') commands = MOBILE_TERMINAL_RENT_COMMANDS;
            if (tile.id === 'loot') commands = commands.filter(command => !/^look(?:\s|$)/i.test(command.command.trim()));
            if (tile.id === 'take') commands = [...commands, MOBILE_TERMINAL_TAKE_ALL];
            if (tile.id === 'group') commands = GROUP_ACTIONS;
            if (tile.id === 'mount') {
                const have = new Set(commands.map(c => c.command.trim().split(/\s+/)[0]?.toLowerCase()));
                commands = [...commands, ...MOBILE_TERMINAL_MOUNT_FALLBACKS.filter(fb => !have.has(fb.command.split(/\s+/)[0]))];
            }
            if ((tile.id === 'room' || tile.id === 'equipped' || tile.id === 'inventory')
                && !commands.some(c => c.id === MOBILE_TERMINAL_GET_FROM_BUTTON.id)) {
                const getIdx = commands.findIndex(c => /^get(?:\s|$)/i.test(c.command.trim()));
                commands = getIdx >= 0
                    ? [...commands.slice(0, getIdx + 1), MOBILE_TERMINAL_GET_FROM_BUTTON, ...commands.slice(getIdx + 1)]
                    : [...commands, MOBILE_TERMINAL_GET_FROM_BUTTON];
            }
            return { ...tile, commands };
        });
    }, [controller.menuButtons, hasRescue, tree.grouped, tree.sectionFor]);

    const baseTiles = useMemo<MobileTerminalTile[]>(() => families.map(tile => {
        const saved = characters[character]?.find(button => button.id === `mobile-terminal-${tile.id}`);
        const manuallyArranged = Boolean(saved && (customized[character]?.includes(saved.id) || hasMobileTileArrangement(saved)));
        if (manuallyArranged && saved) return { ...tile, button: saved };
        if (tile.id === 'skills' || tile.id === 'spells') {
            const updated = abilityDefaultsUpdated?.[character]?.includes(tile.id) || false;
            const base = saved && updated ? saved : createMobileTerminalTileButton(tile, tile.commands);
            const computed = fillTerminalAbilityDirections(base, tile.commands, !updated);
            return { ...tile, button: saved && sameBindings(saved, computed) ? saved : computed };
        }
        const computed = completeMobileTileBindings(saved || createMobileTerminalTileButton(tile, tile.commands), tile.commands);
        return { ...tile, button: saved && sameBindings(saved, computed) ? saved : computed };
    }), [families, character, characters, customized, abilityDefaultsUpdated]);

    useEffect(() => {
        const changed = baseTiles.filter(tile => tile.commands.length
            && characters[character]?.find(button => button.id === tile.button.id) !== tile.button);
        if (changed.length) {
            update(character, previous => [
                ...previous.filter(button => !changed.some(tile => tile.button.id === button.id)),
                ...changed.map(tile => tile.button),
            ]);
        }
        const ready = baseTiles.filter(tile => (tile.id === 'skills' || tile.id === 'spells') && tile.commands.length
            && !abilityDefaultsUpdated?.[character]?.includes(tile.id)).map(tile => tile.id);
        if (ready.length) markAbilityDefaultsUpdated(character, ready);
    }, [baseTiles, character, characters, update, abilityDefaultsUpdated, markAbilityDefaultsUpdated]);

    const getTileTargets = useCallback((tileId: TerminalTileId): CommandActionTargetEntry[] => {
        const entries = controller.entries || [];
        switch (tileId) {
            case 'loot':
            case 'take':
                return entries.filter(e => isTerminalLootTarget(e, tileId));
            case 'equipped':
                return entries.filter(e => e.group === 'worn');
            case 'inventory':
                return entries.filter(e => e.group === 'inventory');
            case 'use':
                return entries.filter(e => e.group === 'inventory' || e.group === 'worn');
            case 'room':
                return [
                    ROOM_ENTRY,
                    ...entries.filter(e => e.scope === 'room' && (e.group === 'npcs' || e.group === 'players' || e.group === 'objects' || e.category === 'cat-exit')),
                ];
            case 'doors':
                return entries.filter(e => e.category === 'cat-exit' && e.hasDoor === true);
            case 'food':
                return entries.filter(e => e.group === 'inventory');
            case 'mount':
                return entries.filter(e => e.category === 'cat-mount' || /horse|pony|mule|mount|steed|warg/i.test(e.label));
            case 'group': {
                const members = controller.vitals.groupMembers || [];
                return members.map(member => {
                    const name = getGroupMemberName(member);
                    const hp = getGroupMemberHits(member);
                    return {
                        id: `group-${String(member.id ?? name)}`,
                        label: hp ? `${name} (${hp})` : name,
                        keyword: name,
                        context: name,
                        category: 'cat-ally',
                        group: 'group',
                        scope: 'room',
                        groupMember: member,
                    };
                });
            }
            case 'chat':
                return [
                    ...entries.filter(e => (e.group === 'players' || e.group === 'npcs') && e.scope === 'room'),
                    ROOM_ENTRY,
                ];
            case 'fight':
            case 'skills':
            case 'spells':
                return [
                    ...entries.filter(e => (e.group === 'npcs' || e.group === 'players') && e.scope === 'room'),
                    SELF_ENTRY,
                ];
            case 'protect':
                return entries.filter(e => e.scope === 'room' && (e.group === 'players' || e.group === 'npcs' || e.group === 'group'));
            case 'info':
            default:
                return [];
        }
    }, [controller.entries, controller.vitals.groupMembers]);

    const getValidTargetsForCommand = useCallback((tileId: TerminalTileId, button: CustomButton): CommandActionTargetEntry[] => {
        if (isDoorPresenceSpellCommand(button.command)) return getTileTargets('doors');
        if (isRemotePlayerSpellCommand(button.command)) return getLocateLifeTargets(controller.game.whoList || []);
        if (/^(?:cast\s+['"]store['"]|store)(?:\s|$)/i.test(button.command.trim())) {
            const spellsTile = baseTiles.find(t => t.id === 'spells');
            const seen = new Set<string>();
            return (spellsTile?.commands || []).flatMap(cmd => {
                const name = cmd.command.trim().match(/^cast\s+['"]([^'"]+)['"]/i)?.[1]?.trim().toLowerCase();
                if (!name || name === 'store' || seen.has(name)) return [];
                if (cmd.setId !== 'Mage' && getPracticeClassKey(name) !== 'mage') return [];
                seen.add(name);
                return [{
                    id: `store-spell:${name}`,
                    label: name,
                    keyword: name,
                    context: name,
                    category: 'cat-command-option',
                    group: 'objects',
                    scope: 'self',
                } satisfies CommandActionTargetEntry];
            });
        }
        const keyedSpell = parseKeyedSpellCommand(button.command);
        if (keyedSpell) return getMobileTerminalMagicKeys(getMagicKeysForSpell(teleportTargets, keyedSpell.spell));
        if (isCommandTreeSearchAction(button)) return getCommandTreeSearchTargets();
        if (/^whois(?:\s|$)/i.test(button.command.trim())) return getOnlineCommunicationTargets(controller.game.whoList || []);
        if (tileId === 'group' && button.id.startsWith('mobile-group-')) {
            const members = getTileTargets('group').filter(entry => entry.groupMember?.type !== 'you' && entry.context.toLowerCase() !== character);
            if (button.id !== 'mobile-group-add') return members;
            const memberNames = new Set(members.map(entry => entry.context.toLowerCase()));
            return (controller.entries || []).filter(entry => entry.scope === 'room' && (entry.group === 'players' || entry.group === 'npcs')
                && entry.context.toLowerCase() !== character && !memberNames.has(entry.context.toLowerCase()));
        }
        if (isMobileCommandTargetless(button, tileId)) return [];
        if (tileId === 'chat') {
            const trimmed = button.command.trim();
            if (/^tell\b/i.test(trimmed) && !/^tell\s+group\b/i.test(trimmed)) {
                return [GROUP_TELL_TARGET, ...getOnlineCommunicationTargets(controller.game.whoList || [])
                    .filter(entry => entry.context.toLowerCase() !== character)];
            }
            if (/^(?:whisper|ask)\b/i.test(trimmed)) {
                return controller.entries.filter(e => (e.group === 'players' || e.group === 'npcs') && e.scope === 'room');
            }
        }
        if ((tileId === 'equipped' || tileId === 'inventory' || tileId === 'room')
            && /^(?:open|close)(?:\s|$)/i.test(button.command.trim())) {
            const wantMeta = tileId === 'equipped' ? 'worn' : tileId === 'inventory' ? 'inventory' : 'room';
            return getContainerTargetSuggestions(
                controller.game.roomItems || [],
                controller.ui.displayInventoryLines || [],
                controller.ui.displayEqLines || [],
            )
                .filter(c => c.meta === wantMeta)
                .map(c => ({
                    id: c.key,
                    label: c.label,
                    keyword: c.keyword || c.value,
                    context: c.value,
                    category: wantMeta === 'worn' ? 'cat-equipment-object' : wantMeta === 'inventory' ? 'cat-inventory-object' : 'cat-room-object',
                    group: wantMeta === 'worn' ? 'worn' : wantMeta === 'inventory' ? 'inventory' : 'objects',
                    scope: wantMeta === 'room' ? 'room' : 'self',
                }));
        }
        const baseTargets = getTileTargets(tileId);
        const eligible = tree.targetsFor(button) || [];
        if (tileId === 'use') return eligible;
        if (tileId === 'protect') return eligible;
        if (tileId === 'loot' || tileId === 'take') return baseTargets;
        const isOffensive = isCommandTreeOffensiveTargetAction(button);
        const abilityGroup = getTerminalAbilityGroup(button).id;
        const friendlyAbility = (tileId === 'skills' || tileId === 'spells') && (abilityGroup === 'heal' || abilityGroup === 'buffs');
        const allowedTarget = (entry: CommandActionTargetEntry) => !friendlyAbility
            || (entry.group !== 'npcs' && entry.group !== 'players' && entry.group !== 'group')
            || entry.scope === 'self' || entry.category === 'cat-ally' || entry.category === 'cat-ally-remote' || Boolean(entry.groupMember);
        if (!eligible.length) return isOffensive ? [] : baseTargets.filter(allowedTarget);
        if (eligible.some(e => e.category === 'cat-command-option')) return eligible;
        const eligibleIds = new Set(eligible.map(e => e.id));
        const eligibleContexts = new Set(eligible.map(e => e.context.toLowerCase()));
        const filtered = baseTargets.filter(entry => allowedTarget(entry) &&
            (!isOffensive || (entry.id !== 'command-panel-self' && entry.category !== 'cat-ally' && entry.category !== 'cat-ally-remote' && entry.group !== 'group' && !entry.groupMember))
            && (eligibleIds.has(entry.id)
                || eligibleContexts.has(entry.context.toLowerCase())
                || (entry.id === 'command-panel-room' && eligibleIds.has('command-panel-room'))
                || (tileId === 'group' && entry.groupMember !== undefined))
        );
        return filtered.length ? filtered : eligible.filter(allowedTarget);
    }, [baseTiles, character, controller.entries, controller.game.roomItems, controller.game.whoList, controller.ui.displayEqLines, controller.ui.displayInventoryLines, getTileTargets, teleportTargets, tree]);

    const hasRoomWater = useRoomDrinkWater();
    const getFoodQuickTarget = useCallback((button: CustomButton): CommandActionTargetEntry | undefined => {
        const verb = button.command.trim().split(/\s+/)[0]?.toLowerCase();
        if (!['eat', 'taste', 'drink', 'sip', 'quaff'].includes(verb)) return undefined;
        const targets = tree.targetsFor(button) || [];
        if (verb === 'drink' || verb === 'sip') {
            return targets.find(entry => entry.scope === 'room' && entry.group === 'objects')
                || (hasRoomWater ? { ...ROOM_ENTRY, id: 'room-drink-water', label: 'water', keyword: 'water', context: 'water' } : undefined)
                || targets.find(entry => entry.group === 'inventory')
                || targets.find(entry => entry.group === 'worn');
        }
        return targets.find(entry => entry.scope === 'room' && entry.group === 'objects')
            || targets.find(entry => entry.group === 'inventory')
            || targets.find(entry => entry.group === 'worn')
            || targets.find(entry => entry.scope === 'room' && entry.group === 'objects');
    }, [tree, hasRoomWater]);

    const executeQuick = useCallback((button: CustomButton, event: React.MouseEvent, tileId?: TerminalTileId) => {
        if (controller.isHelpMode) { controller.executeHelp(button.command); return; }
        if (tileId === 'take' && button.id === MOBILE_TERMINAL_TAKE_ALL.id) {
            const commands = getMobileTakeAllCommands(controller.entries || []);
            if (commands.length) executeCommandPanelInput(controller.game, commands.join('; '));
            return;
        }
        if (button.id === 'mobile-terminal-sell-mount') { useScavengeLootSlotStore.getState().sell?.(); return; }
        if (button.id === 'prediction-butcher-corpse' || button.id === 'prediction-drain-corpse') {
            executeCommandPanelInput(controller.game, button.command.replace(/%n(?:\|[^\s]+)?/g, 'corpse')); return;
        }
        if (tileId === 'loot' && ['mobile-terminal-loot-all', 'mobile-terminal-get-from'].includes(button.id)) {
            const mode = button.id === 'mobile-terminal-loot-all' ? 'all' : 'valuables';
            useScavengeLootSlotStore.getState().setMode(mode);
            useScavengeLootSlotStore.getState().loot?.(mode); return;
        }
        if (tileId === 'loot' && /^butcher\b/i.test(button.command)) {
            useScavengeLootSlotStore.getState().setMode('butcher');
            useScavengeLootSlotStore.getState().loot?.('butcher'); return;
        }
        if (isFollowersCommandAction(button)) { useTacticalCommandPrefixStore.getState().armFollowers(); return; }
        if (tileId === 'group' && /^(?:group|assist|ass)(?:\s+%n(?:\|[^\s]+)?)?$/i.test(button.command.trim())) {
            executeCommandPanelInput(controller.game, button.command.trim().split(/\s+/)[0]); return;
        }
        if ((tileId === 'skills' || tileId === 'spells') && panelData.status.skills !== 'ready') {
            panelData.request('skills');
            return;
        }
        if (isLocateLifeCommand(button.command)) {
            executeCommandPanelInput(controller.game, button.command.replace(/%n(?:\|[^\s]+)?/g, '').trim());
            return;
        }
        if (button.setId === 'Inn' || button.setId === 'social list') { executeCommandPanelInput(controller.game, button.command); return; }
        const verb = button.command.trim().split(/\s+/)[0]?.toLowerCase() || '';
        if (isCommandTreePracticeAction(button) || verb === 'practice') {
            if (!controller.practice.open) panelData.request('skills');
            return;
        }
        if (button.setId === 'trait-communication' || ['say', 'tell', 'whisper', 'ask', 'narrate', 'yell', 'shout', 'sing', 'pray'].includes(verb) || /^tell\s+group\b/i.test(button.command.trim())) {
            controller.communication.handleCommand(button.command.replace(/%n(?:\|[^\s]+)?/g, '').trim());
            return;
        }
        if (isCommandTreeTransfer(button)) { executeUntargetedTransferCommand(controller, button, event); return; }
        if (isCommandTreeObservation(button) || /^(?:assist|ass)(?:\s|$)/i.test(button.command)) {
            const cleanObs = button.command.replace(/%n(?:\|[^\s]+)?/g, '').replace(/\s+/g, ' ').trim();
            if (cleanObs) executeCommandPanelInput(controller.game, cleanObs);
            return;
        }
        const target = isCommandTreeOffensiveTargetAction(button) && !isMobileCommandTargetless(button, tileId)
            ? getDefaultCommandTarget(controller, tree.targetsFor(button) || [], button) : null;
        if (target) {
            executeCommandPanelInput(controller.game, button.command.replace(/%n(?:\|[^\s]+)?/g, getMobileTileTargetToken(target)).trim());
            return;
        }
        const cleanCmd = button.command.replace(/%n\|([^\s]+)/g, '$1').replace(/%n/g, '').replace(/\s+/g, ' ').trim();
        if (cleanCmd) {
            const finalCmd = tileId === 'doors' && /^(?:open|close|lock|unlock|pick|knock)$/i.test(cleanCmd) ? `${cleanCmd} exit` : cleanCmd;
            executeCommandPanelInput(controller.game, finalCmd);
        }
    }, [controller, panelData, tree]);

    const executePair = useCallback((button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => {
        if (controller.isHelpMode) { controller.executeHelp(button.command); return; }
        if (isTerminalLootTarget(target, 'loot') && ['mobile-terminal-loot-all', 'mobile-terminal-get-from'].includes(button.id)) {
            const mode = button.id === 'mobile-terminal-loot-all' ? 'all' : 'valuables';
            useScavengeLootSlotStore.getState().setMode(mode);
            useScavengeLootSlotStore.getState().loot?.(mode, getMobileTileTargetToken(target)); return;
        }
        if (/^butcher\b/i.test(button.command)) useScavengeLootSlotStore.getState().setMode('butcher');
        if (isFollowersCommandAction(button)) { useTacticalCommandPrefixStore.getState().armFollowers(); return; }
        if (isRemotePlayerSpellCommand(button.command) && target.id === CUSTOM_LOCATE_LIFE_TARGET) {
            useInputStore.getState().setInput(`${button.command.replace(/%n(?:\|[^\s]+)?/g, '').trim()} `);
            focusVisibleCommandInput();
            return;
        }
        if (button.id === 'mobile-terminal-take-all') {
            const targetToken = getMobileTileTargetToken(target);
            const command = isTerminalLootTarget(target, 'loot') ? `get all ${targetToken}` : `get ${targetToken}`;
            executeCommandPanelInput(controller.game, command);
            return;
        }
        const cleanBase = button.command.replace(/%n(?:\|[^\s]+)?/g, '').replace(/\s+/g, ' ').trim();
        const targetToken = getMobileTileTargetToken(target);
        if (button.setId === 'social list') { executeCommandPanelInput(controller.game, target.id === 'command-panel-room' ? cleanBase : `${cleanBase} ${targetToken}`); return; }
        const verb = cleanBase.split(/\s+/)[0]?.toLowerCase() || '';
        if (button.setId === 'trait-communication' || ['say', 'tell', 'whisper', 'ask', 'narrate', 'yell', 'shout', 'sing', 'pray'].includes(verb)) {
            controller.communication.handleCommand((target.id === 'command-panel-room' ? cleanBase : `${cleanBase} ${targetToken}`).trim());
            return;
        }
        if (target.id === 'command-panel-room') { executeCommandPanelInput(controller.game, cleanBase); return; }
        const resolved = /%n/.test(button.command)
            ? button.command.replace(/%n(?:\|[^\s]+)?/g, targetToken)
            : `${cleanBase} ${targetToken}`;
        executeCommandPanelInput(controller.game, resolved.replace(/\s+/g, ' ').trim());
        void event;
    }, [controller]);

    const swipeFallbacks = useRef(new WeakMap<MobileTerminalTile, Partial<Record<SwipeDirection, CustomButton>>>());
    const getSwipeCommand = useCallback((tile: MobileTerminalTile, dir: SwipeDirection): CustomButton | null => {
        let slots = swipeFallbacks.current.get(tile);
        if (!slots) {
            slots = {};
            const directions: SwipeDirection[] = ['up', 'right', 'down', 'left', 'nw', 'ne', 'sw', 'se'];
            const used = new Set<string>();
            for (const direction of directions) {
                const command = tile.button.swipeCommands?.[direction];
                const match = tile.commands.find(entry => entry.command === command);
                if (match && !used.has(match.command)) { slots[direction] = match; used.add(match.command); }
            }
            const remaining = tile.commands.filter(entry => entry.command.trim() && !used.has(entry.command));
            for (const direction of directions) {
                if (slots[direction]) continue;
                const next = remaining.shift();
                if (!next) break;
                slots[direction] = next;
                used.add(next.command);
                while (remaining.length && used.has(remaining[0].command)) remaining.shift();
            }
            swipeFallbacks.current.set(tile, slots);
        }
        return slots[dir] || null;
    }, []);

    const assignTileSlot = useCallback((tile: MobileTerminalTile, slot: 'center' | SwipeDirection, cmd: CustomButton) => {
        const nextSwipes = { ...(tile.button.swipeCommands || {}) };
        for (const k of Object.keys(nextSwipes) as SwipeDirection[]) if (nextSwipes[k] === cmd.command) delete nextSwipes[k];
        if (slot === 'center') clearLastAction(character, tile.id);
        arrange(character, slot === 'center'
            ? { ...tile.button, command: cmd.command, swipeCommands: nextSwipes }
            : { ...tile.button, command: tile.button.command === cmd.command ? '' : tile.button.command, swipeCommands: { ...nextSwipes, [slot]: cmd.command } });
    }, [arrange, character, clearLastAction]);

    const clearTileSlot = useCallback((tile: MobileTerminalTile, slot: 'center' | SwipeDirection) => {
        const nextSwipes = { ...(tile.button.swipeCommands || {}) };
        if (slot !== 'center') delete nextSwipes[slot];
        else clearLastAction(character, tile.id);
        arrange(character, slot === 'center' ? { ...tile.button, command: '', swipeCommands: nextSwipes } : { ...tile.button, swipeCommands: nextSwipes });
    }, [arrange, character, clearLastAction]);

    const resetTileBindings = useCallback((tile: MobileTerminalTile) => {
        clearLastAction(character, tile.id);
        arrange(character, createMobileTerminalTileButton(tile, tile.commands));
    }, [arrange, character, clearLastAction]);

    const rememberAction = useCallback((tileKey: string | undefined, command: CustomButton) => {
        if (!tileKey || controller.isHelpMode || !command.command.trim() || tileKey.startsWith('sug-') || tileKey === 'fixed-mount') return;
        recordLastAction(character, tileKey, command.command);
    }, [character, controller.isHelpMode, recordLastAction]);

    const groupCount = controller.vitals.groupMembers?.length || 0;
    const isRiding = useVitalsStore(s => s.isRiding);
    const position = useVitalsStore(s => s.position);
    const terrain = useRoomStore(s => s.terrain);
    const roomItems = useRoomStore(s => s.items);
    const roomDesc = useRoomStore(s => s.roomDesc);
    const visibleRoomSubjects = useRoomStore(s => s.visibleRoomSubjects);
    const fireRe = /\b(fire|campfire|hearth|fireplace|brazier|bonfire)\b/i;
    const hasRoomFire = roomItems.some(item => fireRe.test(`${item.name || ''} ${item.short || ''} ${item.shortdesc || ''} ${item.desc || ''} ${item.keyword || ''}`))
        || visibleRoomSubjects.some(subject => fireRe.test(`${subject.label || ''} ${subject.line || ''}`))
        || fireRe.test(roomDesc || '');
    const invLines = controller.ui.displayInventoryLines || [];
    const eqLines = controller.ui.displayEqLines || [];
    const cookableLine = invLines.find(line => /\braw\b.*\b(meat|dough)\b|\b(meat|dough)\b.*\braw\b/i.test(line.text || ''));
    const cookableWord = cookableLine ? (/\bdough\b/i.test(cookableLine.text || '') ? 'dough' : 'meat') : undefined;
    const hasPanInLines = [...invLines, ...eqLines].some(line => /\bpan\b/i.test(line.text || ''));
    const canCamp = (!position || position.toLowerCase() === 'standing') && !isRiding && Boolean(terrain)
        && !/\b(water|shallow|deep|underwater|river|lake|ocean|sea|rapids|city|town|building|indoors|indoor)\b/i.test(terrain);
    const combatOpponent = useCombatStore(s => s.opponentName);
    const combatOpponentId = useCombatStore(s => s.opponentId);
    const inCombat = useVitalsStore(s => s.inCombat || s.position === 'fighting')
        || Boolean(controller.game.inCombat || combatOpponent || combatOpponentId !== null || selfMember?.fighting);
    const { hp: adaptiveHp, maxHp: adaptiveMaxHp, hpStatus: adaptiveHpStatus, moveStatus: adaptiveMoveStatus } = useVitalsStore(useShallow(s => ({
        hp: s.gmcpVitals.hp,
        maxHp: s.gmcpVitals.maxHp,
        hpStatus: s.gmcpVitals.hpStatus,
        moveStatus: s.gmcpVitals.moveStatus,
    })));
    const adaptiveConditions = useVitalsStore(s => s.conditions);
    const currentHpStatus = useVitalsStore(s => s.hpStatus);
    const currentMoveStatus = useVitalsStore(s => s.moveStatus);
    const adaptiveAffects = useVitalsStore(s => s.characterInfo.affectedBy);
    const characterRace = useVitalsStore(s => s.characterInfo.race);
    const hasRoomNpc = (controller.entries || []).some(entry => entry.group === 'npcs' && entry.scope === 'room');
    const fixedAbilityIds = baseTiles.filter(tile => customized[character]?.includes(tile.button.id) || hasMobileTileArrangement(tile.button))
        .map(tile => tile.button.id);
    const adaptiveTiles = useAdaptiveTerminalAbilities(baseTiles, {
        character, combat: inCombat, nearbyNpc: hasRoomNpc, hungry: isHungry, thirsty: isThirsty,
        hp: adaptiveHp, maxHp: adaptiveMaxHp, hpStatus: currentHpStatus || adaptiveHpStatus, moveStatus: currentMoveStatus || adaptiveMoveStatus,
        conditions: adaptiveConditions, affects: adaptiveAffects, customized: fixedAbilityIds,
    });
    const tiles = adaptiveTiles;
    const atInn = useRoomRentService();
    const atSeekRivendell = useRoomSeekRivendell();
    const fluidContainerRe = /\b(waterskin|skin|flask|canteen|bottle|jug|pitcher|cup|goblet|mug|bowl|vessel|vial|barrel|keg|flagon|carafe)\b/i;
    const fluidContainerLine = [...invLines, ...eqLines].find(line => fluidContainerRe.test(line.text || ''));
    const fluidContainerFallback = fluidContainerLine?.text?.match(fluidContainerRe)?.[1]?.toLowerCase();
    const atPractice = Boolean(controller.practice.guild?.hasGuildmaster);
    const foodTile = tiles.find(tile => tile.id === 'food');
    const eatCommand = foodTile?.commands.find(button => /^eat(?:\s|$)/i.test(button.command.trim()));
    const drinkCommand = foodTile?.commands.find(button => /^drink(?:\s|$)/i.test(button.command.trim()));
    const hasFood = Boolean(eatCommand && getFoodQuickTarget(eatCommand));
    const hasDrink = Boolean(drinkCommand && getFoodQuickTarget(drinkCommand));
    const hasGroundFood = Boolean(eatCommand && (tree.targetsFor(eatCommand) || []).some(entry => entry.scope === 'room' && entry.group === 'objects'));
    const hasRoomDrink = Boolean(drinkCommand && (hasRoomWater || (tree.targetsFor(drinkCommand) || []).some(entry => entry.scope === 'room' && entry.group === 'objects')));
    const groupHealing = getHurtGroupHealing(controller.vitals.groupMembers || [], controller.entries || [], character);
    const groupMoves = getTiredGroupMoves(controller.vitals.groupMembers || [], controller.entries || [], character);
    const suggestedTiles = useMemo(() => buildSuggestedTerminalTiles({
        tiles, entries: controller.entries || [], inCombat,
        isOrc: /orc/i.test(characterRace || ''),
        recentReply,
        followInvitation,
        armourExpired,
        hiddenPresence,
        recentDeathInRoom,
        groupHealNeeded: groupHealing.needed, groupHealTarget: groupHealing.target,
        groupMovesNeeded: groupMoves.needed, groupMovesTarget: groupMoves.target,
        currentTarget: controller.vitals.target || automaticTarget, atShop: Boolean(controller.shop.atShop ?? controller.shop.available),
        atPractice, atInn, atSeekRivendell, canCamp, hasRoomFire, hasRoomWater, fluidContainerFallback, cookableWord, hasPanInLines, groupCount, isHungry, isThirsty, hasFood, hasDrink, hasGroundFood, hasRoomDrink, isRiding,
        hurt: /^(hurt|wounded|bad|awful|dying|stunned|incapacitated|unconscious)$/i.test(currentHpStatus || adaptiveHpStatus || '')
            || (!(currentHpStatus || adaptiveHpStatus) && adaptiveMaxHp > 0 && adaptiveHp / adaptiveMaxHp <= 0.66),
        tired: /^(tired|slow|weak|fainting|exhausted)$/i.test(currentMoveStatus || adaptiveMoveStatus || ''),
        wounded: [...(adaptiveAffects || []), ...Object.entries(adaptiveConditions || {}).filter(([, active]) => active).map(([name]) => name)].some(value => /\b(wound|bleeding|unbound|unbandaged)\b|\bnot\s+(bandaged|bound)\b/i.test(value)),
        conditions: [...(adaptiveAffects || []), ...Object.entries(adaptiveConditions || {}).filter(([, active]) => active).map(([name]) => name)],
    }), [atInn, atSeekRivendell, canCamp, characterRace, hasRoomFire, hasRoomWater, fluidContainerFallback, cookableWord, hasPanInLines, atPractice, combatOpponent, controller.entries, controller.shop.atShop, controller.shop.available, controller.vitals.target, automaticTarget, groupCount, hasDrink, hasFood, hasGroundFood, hasRoomDrink, inCombat, isHungry, isRiding, isThirsty, tiles, adaptiveHp, adaptiveMaxHp, adaptiveHpStatus, adaptiveMoveStatus, currentHpStatus, currentMoveStatus, adaptiveAffects, adaptiveConditions, recentReply, followInvitation, armourExpired, hiddenPresence, recentDeathInRoom, groupHealing.needed, groupHealing.target, groupMoves.needed, groupMoves.target]);
    const defaults = useMemo(
        () => buildFixedTerminalTiles(tiles, suggestedTiles, controller.entries || [], controller.vitals.target || automaticTarget, abilitySyncStatus !== 'ready'),
        [tiles, suggestedTiles, controller.entries, controller.vitals.target, automaticTarget, abilitySyncStatus],
    );
    const editorState = useTerminalDeckEditorStore(state => state.characters[character]);
    const editableTiles = useMemo(
        () => getEditableTerminalTiles(defaults, tiles).map(tile => applyTerminalBinding(tile, editorState?.bindings[tile.suggestedKey])),
        [defaults, tiles, editorState?.bindings],
    );
    const charLastActions = lastActions?.[character];
    useEffect(() => {
        if (character === 'guest') return;
        const marker = `mume-clear-initial-tile-centers-v1:${character}`;
        try {
            if (localStorage.getItem(marker)) return;
            const saved = useMobileCommandTilesStore.getState().lastActions[character];
            if (/^(?:order followers|command)(?:\s|$)/i.test(saved?.['fixed-control'] || '')) clearLastAction(character, 'fixed-control');
            if (/^(?:(?:cast\s+['"]?)?magic missile|missile)\b/i.test(saved?.['fixed-damage'] || '')) clearLastAction(character, 'fixed-damage');
            localStorage.setItem(marker, '1');
        } catch { /* Storage may be unavailable. */ }
    }, [character, clearLastAction]);
    const applyLastAction = useCallback(<T extends MobileTerminalTile>(tile: T, key: string): T => {
        const lastCmd = charLastActions?.[key];
        if (!lastCmd) return tile;
        const match = tile.commands.find(entry => entry.command === lastCmd);
        if (!match) return tile;
        if ('suggestedCommand' in tile) {
            return { ...tile, suggestedCommand: match, button: { ...tile.button, command: match.command, actionType: match.actionType || 'command', setId: match.setId } };
        }
        return tile.button.command === match.command ? tile : { ...tile, button: { ...tile.button, command: match.command, actionType: match.actionType || 'command', setId: match.setId } };
    }, [charLastActions]);
    const fixedTiles = useMemo(
        () => (abilitySyncStatus === 'ready' ? resolveTerminalDeckSlots(defaults, editableTiles, editorState?.slots) : defaults).map(tile => {
            if (charLastActions?.[tile.suggestedKey]) return applyLastAction(tile, tile.suggestedKey);
            return tile;
        }),
        [defaults, editableTiles, editorState?.slots, editorState?.bindings, charLastActions, applyLastAction, abilitySyncStatus],
    );

    const socialTile = useMemo<MobileTerminalTile>(() => {
        const base = MOBILE_TERMINAL_TILES.find(t => t.id === 'chat')!;
        const commands = getFallbackSocialCommands([]);
        return { ...base, label: 'Social', accent: '#d0afea', itemsHeader: 'Targets', commands, button: createMobileTerminalTileButton(base, commands) };
    }, []);

    const editedSuggestions = suggestedTiles.map(tile => {
        const edited = applyTerminalBinding(tile, editorState?.bindings[tile.suggestedKey]);
        return edited.id === 'food' ? { ...edited, suggestedTarget: getFoodQuickTarget(edited.suggestedCommand) } : edited;
    });
    const predictionOrderRef = useRef<string[]>([]);
    const orderedSuggestions = (() => {
        const present = new Set(editedSuggestions.map(tile => tile.suggestedKey));
        const kept = predictionOrderRef.current.filter(key => present.has(key));
        const keptSet = new Set(kept);
        for (const tile of editedSuggestions) {
            if (!keptSet.has(tile.suggestedKey)) {
                kept.push(tile.suggestedKey);
                keptSet.add(tile.suggestedKey);
            }
        }
        predictionOrderRef.current = kept;
        const byKey = new Map(editedSuggestions.map(tile => [tile.suggestedKey, tile]));
        return kept.map(key => byKey.get(key)!).filter(Boolean);
    })();
    return { character, tiles, allTiles: tiles.filter(tile => tile.id !== 'loot' && tile.id !== 'take' && tile.id !== 'rent' && tile.id !== 'group').map(tile => applyLastAction(tile, tile.id)), socialTile, suggestedTiles: orderedSuggestions, fixedTiles, editableTiles, groupCount, getTileTargets, getValidTargetsForCommand, getFoodQuickTarget, executeQuick, executePair, getSwipeCommand, assignTileSlot, clearTileSlot, resetTileBindings, rememberAction, syncAbilitiesIfNeeded, abilitySyncStatus };
};
