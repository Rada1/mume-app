/** @file logObjectOrdinals.ts - Number repeated object and room-entity selectors in log listings. */
import type { EntityToken, Message } from '../types';
import { getInlineCategoryAxes } from './inlineCategoryAxes';
import { formatMumeTarget } from './keywordUtils';

interface ExtractedObject { tokenIndex: number; token: EntityToken; keyword: string; scope: string }
interface Occurrence extends ExtractedObject { messageIndex: number }

const extractedObjectsCache = new WeakMap<Message, ExtractedObject[]>();
const numberedMessageCache = new WeakMap<Message, Map<string, Message>>();

function getMessageObjects(message: Message): ExtractedObject[] {
    const cached = extractedObjectsCache.get(message);
    if (cached) return cached;

    const tokens = message.tokens;
    if (!tokens?.length) {
        const empty: ExtractedObject[] = [];
        extractedObjectsCache.set(message, empty);
        return empty;
    }

    const objects: ExtractedObject[] = [];
    for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
        const token = tokens[tokenIndex];
        if (token.type !== 'entity' || (!token.metadata?.category && token.metadata?.kind !== 'object')) continue;
        const axes = getInlineCategoryAxes(token.metadata?.category);
        if ((!axes.isObject && !(axes.isCharacter && message.isRoomContentsLine))
            || token.metadata?.category === 'cat-shop-stock') continue;
        const keyword = formatMumeTarget(token.metadata?.context || token.content)?.replace(/^\d+\./, '');
        if (!keyword) continue;
        const scope = `${axes.family}:${axes.location}:${token.metadata?.parent || ''}`;
        objects.push({ tokenIndex, token, keyword, scope });
    }
    extractedObjectsCache.set(message, objects);
    return objects;
}

function getNumberedMessage(message: Message, updates: Array<{ tokenIndex: number; token: EntityToken; keyword: string; ordinal: number }>): Message {
    const signature = updates.map(u => `${u.tokenIndex}:${u.ordinal}`).join(',');
    let bySignature = numberedMessageCache.get(message);
    if (bySignature) {
        const existing = bySignature.get(signature);
        if (existing) return existing;
    } else {
        bySignature = new Map();
        numberedMessageCache.set(message, bySignature);
    }

    const tokens = [...(message.tokens || [])];
    for (const update of updates) {
        tokens[update.tokenIndex] = {
            ...update.token,
            entityId: `log-object@${message.id}@${update.tokenIndex}`,
            metadata: { ...update.token.metadata, context: `${update.ordinal}.${update.keyword}`, displayOrdinal: update.ordinal },
        };
    }
    const cloned: Message = { ...message, tokens };
    bySignature.set(signature, cloned);
    return cloned;
}

// --- Listing projection ---
function numberListing(messages: Message[]): Message[] {
    const result = messages.slice();
    const updatesByMessage = new Map<number, Array<{ tokenIndex: number; token: EntityToken; keyword: string; ordinal: number }>>();
    let groups = new Map<string, Occurrence[]>();
    const flush = () => {
        for (const items of groups.values()) {
            if (items.length < 2) continue;
            items.forEach((item, index) => {
                let list = updatesByMessage.get(item.messageIndex);
                if (!list) {
                    list = [];
                    updatesByMessage.set(item.messageIndex, list);
                }
                list.push({ tokenIndex: item.tokenIndex, token: item.token, keyword: item.keyword, ordinal: index + 1 });
            });
        }
        groups = new Map();
    };
    let currentScope = '';
    for (let messageIndex = 0; messageIndex < messages.length; messageIndex++) {
        const message = messages[messageIndex];
        const objects = getMessageObjects(message);
        const scope = objects[0].scope;
        if (currentScope && currentScope !== scope) flush();
        currentScope = scope;
        for (const item of objects) {
            const key = `${item.scope}\0${item.keyword.toLowerCase()}`;
            let group = groups.get(key);
            if (!group) {
                group = [];
                groups.set(key, group);
            }
            group.push({ ...item, messageIndex });
        }
    }
    flush();

    for (const [messageIndex, updates] of updatesByMessage) {
        result[messageIndex] = getNumberedMessage(messages[messageIndex], updates);
    }
    return result;
}

// --- Reuse complete listings across appends and mobile history rollover ---
const listings = new WeakMap<Message, { rows: Message[]; numbered: Message[] }>();

function isListingRow(message: Message) {
    return !message.isRoomName && message.type !== 'user' && message.type !== 'prompt'
        && !message.isComm && !message.isCombat && getMessageObjects(message).length > 0;
}

export function numberLogObjects(messages: Message[]): Message[] {
    let result: Message[] | undefined;
    for (let i = 0; i < messages.length; i++) {
        const first = messages[i];
        if (!isListingRow(first)) continue;
        const start = i;
        while (i + 1 < messages.length && isListingRow(messages[i + 1])) i++;
        // Even a single row can contain several copies of the same object.
        if (start === i && getMessageObjects(first).length === 1) continue;
        let listing = listings.get(first);
        if (!listing || listing.rows.length !== i - start + 1 ||
            !listing.rows.every((row, offset) => messages[start + offset] === row)) {
            const rows = messages.slice(start, i + 1);
            listing = { rows, numbered: numberListing(rows) };
            listings.set(first, listing);
        }
        result ??= messages.slice();
        for (let j = start; j <= i; j++) result[j] = listing.numbered[j - start];
    }
    return result ?? messages;
}
