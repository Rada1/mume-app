/**
 * @file useObjectActionTracker.ts
 * @description Applies confirmed object movement messages to room, gear, and container snapshots.
 */

import { useCallback, useEffect, useRef } from 'react';
import type { DrawerLine, GmcpOccupant } from '../../types';
import { extractMumeKeyword } from '../../utils/keywordUtils';
import { isItemContainer } from '../../utils/gameUtils';
import { findObjectOccurrence, getDrawerObjectKeyword, getRoomObjectKeyword, hasObjectTrait } from '../../objects/objectTargetModel';
import { findDrawerItemOccurrence, usePendingObjectCommand } from './usePendingObjectCommand';
import { trackSaddleAction } from './objectSaddleTracker';
import { addEquipmentLine, createItemLine, inferWearSlot, isMoney } from './objectActionUtils';
import { stripResultTail, trackRemoveAction } from './objectRemoveTracker';
import { moveSelectedObject, moveSelectedObjectToContainer, removeConsumedSelection, selectPurchasedObject } from './selectedObjectMovement';

export interface ObjectActionTrackerDeps {
    capture: import('../../types/capture').CaptureController;
    roomNum?: number;
    setInventoryLines: React.Dispatch<React.SetStateAction<DrawerLine[]>>;
    setEqLines: React.Dispatch<React.SetStateAction<DrawerLine[]>>;
    inventoryLines?: DrawerLine[];
    eqLines?: DrawerLine[];
    roomItems?: GmcpOccupant[];
    setRoomItems?: React.Dispatch<React.SetStateAction<GmcpOccupant[]>>;
    containerContents?: Record<string, DrawerLine[]>;
    setContainerContents?: React.Dispatch<React.SetStateAction<Record<string, DrawerLine[]>>>;
    registerEntity?: (id: string, name: string, location: import('../../types').EntityLocation, category?: string) => unknown;
    extractNoun: (text: string) => string;
    ansiConvert: { toHtml: (ansi: string) => string };
    onWear?: () => void;
    onRemove?: () => void;
    onGet?: () => void;
    onDrop?: () => void;
    onSaddle?: () => void;
    onUnsaddle?: (mount: string) => void;
}

export const useObjectActionTracker = (deps: ObjectActionTrackerDeps) => {
    const { getArguments, clear } = usePendingObjectCommand();
    const inventoryLinesRef = useRef(deps.inventoryLines || []);
    const eqLinesRef = useRef(deps.eqLines || []);
    useEffect(() => { inventoryLinesRef.current = deps.inventoryLines || []; }, [deps.inventoryLines]);
    useEffect(() => { eqLinesRef.current = deps.eqLines || []; }, [deps.eqLines]);

    const findContainerId = useCallback((selector: string | undefined): string | null => {
        if (!selector) return null;
        const roomContainers = (deps.roomItems || []).filter(item => hasObjectTrait(item, 'trait-container') || isItemContainer(
            item.name || item.short || item.shortdesc || ''
        )).map(item => ({ id: String(item.id ?? item.objectId ?? ''), keyword: getRoomObjectKeyword(item, item.name || item.short || '') }));
        const gearContainers = [...(deps.inventoryLines || []), ...(deps.eqLines || [])]
            .filter(line => line.isItem && !line.isHeader && (line.isContainer || hasObjectTrait(line, 'trait-container') || isItemContainer(line.text)))
            .map(line => ({ id: line.id, keyword: getDrawerObjectKeyword(line) }));
        const candidates = [...roomContainers, ...gearContainers];
        const index = findObjectOccurrence(candidates, selector, candidate => candidate.keyword);
        return index >= 0 ? candidates[index].id || null : null;
    }, [deps.roomItems, deps.inventoryLines, deps.eqLines]);

    const trackAction = useCallback((cleanLine: string, textOnly: string): boolean => {
        if (deps.capture.hasSession() && !['command_report', 'shop_action'].includes(deps.capture.getActiveType())) return false;
        if (trackSaddleAction(textOnly, getArguments, clear, deps)) return true;

        const purchase = textOnly.match(/^You now have\s+(.+?)\.$/i);
        const buyArgs = purchase ? getArguments(['buy']) : [];
        if (purchase && buyArgs.length) {
            const itemText = purchase[1].replace(/<[^>]*>/g, '').trim();
            const id = `purchased:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
            const item: DrawerLine = { id, stableId:id, entityId:id, text:itemText, html:deps.ansiConvert.toHtml(itemText),
                isItem:true, cmd:'inventorylist', context:deps.extractNoun(itemText) };
            deps.setInventoryLines(previous => [...previous, item]);
            selectPurchasedObject(itemText, buyArgs[buyArgs.length - 1], item, inventoryLinesRef.current, eqLinesRef.current);
            clear(); deps.onGet?.(); return true;
        }

        const moveToEquipment = (itemText: string, slotPrefix: string, verbs: string[]) => {
            const normalizedItem = stripResultTail(itemText);
            const selector = getArguments(verbs)[0] || null;
            const lines = deps.inventoryLines || [];
            const index = findDrawerItemOccurrence(lines, normalizedItem, selector);
            const item = index >= 0 ? lines[index] : createItemLine(normalizedItem, slotPrefix, deps.extractNoun, deps.ansiConvert);
            addEquipmentLine(item, slotPrefix, deps.setEqLines);
            if (index >= 0) {
                const objectId = item.stableId || item.entityId || item.id;
                deps.setInventoryLines(previous => previous.filter(line => (line.stableId || line.entityId || line.id) !== objectId));
            }
        };

        const updateEquipmentSlot = (itemText: string, slotPrefix: string, verbs: string[]) => {
            const normalizedItem = stripResultTail(itemText);
            const selector = getArguments(verbs)[0] || null;
            const lines = deps.eqLines || [];
            const index = findDrawerItemOccurrence(lines, normalizedItem, selector);
            if (index < 0) {
                moveToEquipment(itemText, slotPrefix, verbs);
                return;
            }

            const item = lines[index];
            const objectId = item.stableId || item.entityId || item.id;
            deps.setEqLines(previous => previous.map(line =>
                (line.stableId || line.entityId || line.id) === objectId
                    ? { ...line, prefix: slotPrefix, prefixHtml: undefined, rawText: `${slotPrefix} ${line.text}` }
                    : line
            ));
        };

        const produceMatch = textOnly.match(/^You produce\s+(.+?)\.?$/i);
        if (produceMatch) {
            const taggedObject = cleanLine.match(/^You produce\s+<object\b[^>]*>(.*?)<\/object>\.?$/i)?.[1];
            const itemText = (taggedObject || produceMatch[1])
                .replace(/<[^>]*>/g, '')
                .replace(/[.!]+$/g, '')
                .trim();
            if (!itemText) return false;

            const id = Math.random().toString(36).substring(7);
            deps.registerEntity?.(id, itemText, 'carried', 'cat-inventory-object');
            deps.setInventoryLines(previous => [...previous, {
                id, stableId: id, entityId: id, text: itemText, html: deps.ansiConvert.toHtml(itemText),
                isItem: true, cmd: 'inventorylist', context: deps.extractNoun(itemText)
            }]);
            clear(); deps.onGet?.(); return true;
        }

        const wearMatch = textOnly.match(/^You (?:wear|put on|fasten|sling|slip|tie|buckle|don|drape|loop|attach|wrap) (.*?)\.$/i)
            || textOnly.match(/^You put (.*?) on your .+ finger\.$/i)
            || textOnly.match(/^You put (.*?) over your shoulder\.$/i)
            || textOnly.match(/^You (?:try to )?protect your .+? with (.*?)\.$/i)
            || textOnly.match(/^You (?:place|pull|strap|clasp|slide) (.*?) (?:on|onto|over|around) your .+\.$/i);
        if (wearMatch) {
            const itemText = cleanLine.match(/<object\b[^>]*>(.*?)<\/object>/i)?.[1] || wearMatch[1];
            moveToEquipment(itemText, inferWearSlot(itemText), ['wear']);
            moveSelectedObject(itemText, 'cat-worn-object', getArguments(['wear'])[0], undefined, {
                verb: 'wear', inventory: inventoryLinesRef.current, equipment: eqLinesRef.current,
            });
            clear(); deps.onWear?.(); return true;
        }

        const removeMatch = textOnly.match(/You (remove|stop using|stop holding|stop wielding) (.*?)\./i)
            || cleanLine.match(/You (remove|stop using|stop holding|stop wielding) (.*?)\./i);
        if (removeMatch) {
            const selector = getArguments(['remove'])[0] || null;
            trackRemoveAction(removeMatch[2], selector, inventoryLinesRef, eqLinesRef, deps.setInventoryLines, deps.setEqLines, deps.extractNoun, deps.ansiConvert);
            moveSelectedObject(removeMatch[2], 'cat-inventory-object', selector || undefined, undefined, {
                verb: 'remove', inventory: inventoryLinesRef.current, equipment: eqLinesRef.current,
            });
            clear(); deps.onRemove?.(); return true;
        }

        const putMatch = cleanLine.match(/You put (.*?) in (.*?)\./i);
        if (putMatch) {
            const args = getArguments(['put']);
            const lines = deps.inventoryLines || [];
            const index = findDrawerItemOccurrence(lines, putMatch[1], args[0] || null);
            if (index >= 0) {
                const item = lines[index];
                const objectId = item.stableId || item.entityId || item.id;
                deps.setInventoryLines(previous => previous.filter(line => (line.stableId || line.entityId || line.id) !== objectId));
                const containerSelector = args[1]?.toLowerCase() === 'in' ? args[2] : args[1];
                const containerId = findContainerId(containerSelector);
                if (containerId && deps.setContainerContents) deps.setContainerContents(previous => ({
                    ...previous,
                    [containerId]: [...(previous[containerId] || []), { ...item, cmd: 'containerlist' }]
                }));
            }
            const containerSelector = args[1]?.toLowerCase() === 'in' ? args[2] : args[1];
            if (containerSelector) moveSelectedObjectToContainer(putMatch[1].replace(/<[^>]*>/g, '').trim(), args[0], containerSelector);
            clear(); return true;
        }

        if (/^You pick up .+['’]s reins and start riding (?:him|her|it)\.$/i.test(textOnly)) return true;

        const getMatch = cleanLine.match(/^You (?:get|take|pick) (.*?)(?: from (.*?))?\.$/i);
        if (getMatch) {
            const itemText = getMatch[1].replace(/<[^>]+>/g, '').trim();
            if (isMoney(itemText)) return false;
            const args = getArguments(['get', 'take', 'pick up']);
            const containerSelector = args[1]?.toLowerCase() === 'from' ? args[2] : args[1];
            const isRoomSource = !containerSelector || /^(?:room|ground|floor)$/i.test(containerSelector)
                || Boolean(getMatch[2] && /^(?:room|ground|floor)$/i.test(getMatch[2].trim()));
            let objectId: string | undefined;
            if (isRoomSource && deps.roomItems && deps.setRoomItems) {
                const normalize = (value: string) => value.replace(/<[^>]*>/g, '').replace(/^(?:a|an|the)\s+/i, '').replace(/[.!]+$/g, '').trim().toLowerCase();
                const matching = deps.roomItems.map((item, index) => ({item, index})).filter(({item}) => normalize(item.short || item.shortdesc || item.name || '') === normalize(itemText));
                const index = matching.length === 1 ? matching[0].index : args[0]
                    ? findObjectOccurrence(deps.roomItems, args[0], item => getRoomObjectKeyword(item, item.name || item.short || ''))
                    : deps.roomItems.findIndex(item => getRoomObjectKeyword(item, item.name || item.short || '') === extractMumeKeyword(itemText).toLowerCase());
                if (index >= 0) {
                    const item = deps.roomItems[index];
                    objectId = item.objectId || (item.id !== undefined ? String(item.id) : undefined);
                    const sourceId = objectId;
                    deps.setRoomItems(previous => previous.filter((candidate, candidateIndex) => sourceId
                        ? (candidate.objectId || String(candidate.id ?? '')) !== sourceId
                        : candidateIndex !== index
                    ));
                }
            } else if (deps.setContainerContents) {
                const containerId = findContainerId(containerSelector);
                const contents = containerId ? deps.containerContents?.[containerId] || [] : [];
                const index = findDrawerItemOccurrence(contents, itemText, args[0] || null);
                if (containerId && index >= 0) {
                    const item = contents[index];
                    objectId = item.stableId || item.entityId || item.id;
                    deps.setContainerContents(previous => ({
                        ...previous,
                        [containerId]: (previous[containerId] || []).filter(line => (line.stableId || line.entityId || line.id) !== objectId)
                    }));
                }
            }
            const id = Math.random().toString(36).substring(7);
            deps.setInventoryLines(previous => [...previous, {
                id, stableId: objectId || id, text: itemText, html: deps.ansiConvert.toHtml(itemText),
                isItem: true, cmd: 'inventorylist', context: deps.extractNoun(itemText)
            }]);
            moveSelectedObject(itemText, 'cat-inventory-object', args[0], containerSelector, {
                verb: 'get', inventory: inventoryLinesRef.current, equipment: eqLinesRef.current,
            });
            clear(); deps.onGet?.(); return true;
        }

        const receiveMatch = cleanLine.match(/(.*?) gives you (.*?)\./i);
        if (receiveMatch) {
            if (isMoney(receiveMatch[2])) return false;
            const id = Math.random().toString(36).substring(7);
            deps.setInventoryLines(previous => [...previous, {
                id, stableId: id, text: receiveMatch[2], html: deps.ansiConvert.toHtml(receiveMatch[2]),
                isItem: true, cmd: 'inventorylist', context: deps.extractNoun(receiveMatch[2])
            }]);
            return true;
        }

        const giveMatch = cleanLine.match(/You (give|drop|junk) (.*?)\./i);
        if (giveMatch) {
            if (isMoney(giveMatch[2])) return false;
            const selector = getArguments([giveMatch[1].toLowerCase()])[0] || null;
            const lines = inventoryLinesRef.current;
            const resultItemText = giveMatch[1].toLowerCase() === 'give' ? giveMatch[2].replace(/\s+to\s+.+$/i, '') : giveMatch[2];
            const index = findDrawerItemOccurrence(lines, resultItemText, selector);
            const item = index >= 0 ? lines[index] : null;
            if (item) {
                const objectId = item.stableId || item.entityId || item.id;
                inventoryLinesRef.current = lines.filter(line => (line.stableId || line.entityId || line.id) !== objectId);
                deps.setInventoryLines(previous => previous.filter(line => (line.stableId || line.entityId || line.id) !== objectId));
            }
            if (giveMatch[1].toLowerCase() === 'give') {
                removeConsumedSelection(resultItemText, selector || undefined, 'give');
            }
            if (giveMatch[1].toLowerCase() === 'junk') {
                removeConsumedSelection(resultItemText, selector || undefined, 'junk');
            }
            if (giveMatch[1].toLowerCase() === 'drop') {
                moveSelectedObject(item?.text || resultItemText, 'cat-room-object', selector || undefined, undefined, { verb: 'drop' });
                if (deps.setRoomItems) {
                    const name = stripResultTail(item?.text || giveMatch[2]);
                    const objectId = item?.stableId || item?.entityId || item?.id || `dropped:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
                    deps.setRoomItems(previous => [...previous, { id: objectId, objectId, name, short: name,
                        keyword: item ? getDrawerObjectKeyword(item) : extractMumeKeyword(name) }]);
                    deps.registerEntity?.(objectId, name, 'room', 'cat-room-object');
                }
                deps.onDrop?.();
            }
            clear(); return true;
        }

        const wieldMatch = textOnly.match(/^You (?!(?:have to|need to|must|should)\b)(?:\w+\s+)*(?:wield|hold) (.*?)(?:, .*)?\.$/i);
        if (wieldMatch) {
            const itemText = cleanLine.match(/<object\b[^>]*>(.*?)<\/object>/i)?.[1] || wieldMatch[1];
            moveToEquipment(itemText, '<wielded>', ['wield', 'hold']);
            moveSelectedObject(itemText, 'cat-worn-object', getArguments(['wield', 'hold'])[0], undefined, {
                verb: 'wield', inventory: inventoryLinesRef.current, equipment: eqLinesRef.current,
            });
            clear(); deps.onWear?.(); return true;
        }

        const drawMatch = textOnly.match(/^You (?:\w+\s+)*draw (.*?) from across your back\.$/i);
        if (drawMatch) {
            const itemText = cleanLine.match(/<object\b[^>]*>(.*?)<\/object>/i)?.[1] || drawMatch[1];
            updateEquipmentSlot(itemText, '<wielded>', ['draw']);
            moveSelectedObject(itemText, 'cat-worn-object', getArguments(['draw'])[0], undefined, {
                verb: 'draw', inventory: inventoryLinesRef.current, equipment: eqLinesRef.current,
            });
            clear(); deps.onWear?.(); return true;
        }

        const hangMatch = textOnly.match(/^You (?:\w+\s+)*hang (.*?) across your back\.$/i);
        if (hangMatch) {
            const itemText = cleanLine.match(/<object\b[^>]*>(.*?)<\/object>/i)?.[1] || hangMatch[1];
            updateEquipmentSlot(itemText, '<worn across back>', ['hang', 'wear', 'sling']);
            moveSelectedObject(itemText, 'cat-worn-object', getArguments(['hang', 'wear', 'sling'])[0], undefined, {
                verb: 'hang', inventory: inventoryLinesRef.current, equipment: eqLinesRef.current,
            });
            clear(); deps.onWear?.(); return true;
        }

        const consumeMatch = cleanLine.match(/You (eat|quaff|drink) (.*?)\./i);
        if (consumeMatch) {
            const verb = consumeMatch[1].toLowerCase();
            const selector = getArguments([verb])[0] || null;
            if (verb === 'eat') {
                removeConsumedSelection(consumeMatch[2], selector || undefined, 'eat');
                const inventoryFood = (deps.inventoryLines || []).filter(line =>
                    line.isItem && !line.isHeader && hasObjectTrait(line, 'trait-food')
                ).map(line => ({ location: 'inventory' as const, keyword: getDrawerObjectKeyword(line), line }));
                const roomFood = (deps.roomItems || []).flatMap((item, roomIndex) => hasObjectTrait(item, 'trait-food')
                    ? [{ location: 'room' as const, keyword: getRoomObjectKeyword(item, item.name || item.short || ''), item, roomIndex }]
                    : []);
                const candidates = [...inventoryFood, ...roomFood];
                const responseKeyword = extractMumeKeyword(consumeMatch[2]).toLowerCase();
                const index = selector
                    ? findObjectOccurrence(candidates, selector, candidate => candidate.keyword)
                    : candidates.findIndex(candidate => candidate.keyword === responseKeyword);
                if (index >= 0) {
                    const candidate = candidates[index];
                    if (candidate.location === 'inventory') {
                        const objectId = candidate.line.stableId || candidate.line.entityId || candidate.line.id;
                        deps.setInventoryLines(previous => previous.filter(line => (line.stableId || line.entityId || line.id) !== objectId));
                    } else if (deps.setRoomItems) {
                        const objectId = candidate.item.objectId || String(candidate.item.id ?? '');
                        deps.setRoomItems(previous => previous.filter((item, currentIndex) => objectId
                            ? (item.objectId || String(item.id ?? '')) !== objectId
                            : currentIndex !== candidate.roomIndex
                        ));
                    }
                }
            } else if (verb === 'quaff' && !consumeMatch[0].includes('from')) {
                removeConsumedSelection(consumeMatch[2], selector || undefined, 'quaff');
                const lines = deps.inventoryLines || [];
                const index = findDrawerItemOccurrence(lines, consumeMatch[2], selector);
                if (index >= 0) {
                    const objectId = lines[index].stableId || lines[index].entityId || lines[index].id;
                    deps.setInventoryLines(previous => previous.filter(line => (line.stableId || line.entityId || line.id) !== objectId));
                }
            }
            clear(); return true;
        }

        const dropContinuityArgs = getArguments(['sell', 'mend', 'sacrifice', 'junk']);
        if (dropContinuityArgs[0] && !/^(?:You (?:can't|cannot|don't|do not|aren't|are not)|.*?\b(?:doesn't|does not|won't|will not) want)\b/i.test(textOnly)) {
            const dropMatch = textOnly.match(/^You (?:sell|sacrifice|junk|hand)\s+(.+?)(?:\s+(?:for|to)\s+.+)?\.$/i)
                || textOnly.match(/^.+?\s+(?:buys|mends|repairs)\s+(.+?)(?:\s+for\s+.+)?\.$/i);
            if (dropMatch) {
                const verb = getArguments(['sell']).length ? 'sell' : getArguments(['mend']).length ? 'mend' : getArguments(['sacrifice']).length ? 'sacrifice' : 'junk';
                removeConsumedSelection(dropMatch[1], dropContinuityArgs[0], verb);
                clear(); return true;
            }
        }

        return false;
    }, [deps, getArguments, clear, findContainerId]);

    return { trackAction };
};
