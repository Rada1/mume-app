/** @file logObjectOrdinals.ts - Number repeated object and room-entity selectors in log listings. */
import type { EntityToken, Message } from '../types';
import { getInlineCategoryAxes } from './inlineCategoryAxes';
import { formatMumeTarget } from './keywordUtils';

interface Occurrence { messageIndex: number; tokenIndex: number; token: EntityToken; keyword: string }

// --- Listing projection ---
export function numberLogObjects(messages: Message[]): Message[] {
    const result = messages.slice();
    let groups = new Map<string, Occurrence[]>();
    const flush = () => {
        for (const items of groups.values()) {
            if (items.length < 2) continue;
            items.forEach((item, index) => {
                const message = result[item.messageIndex];
                const tokens = [...(message.tokens || [])];
                tokens[item.tokenIndex] = { ...item.token, entityId: `log-object@${message.id}@${item.tokenIndex}`,
                    metadata: { ...item.token.metadata, context: `${index + 1}.${item.keyword}`, displayOrdinal: index + 1 } };
                result[item.messageIndex] = { ...message, tokens };
            });
        }
        groups = new Map();
    };
    let currentScope = '';
    messages.forEach((message, messageIndex) => {
        if (message.isRoomName || message.type === 'user' || message.type === 'prompt' || message.isComm || message.isCombat) {
            flush(); currentScope = ''; return;
        }
        const objects = (message.tokens || []).flatMap((token, tokenIndex) => {
            if (token.type !== 'entity' || (!token.metadata?.category && token.metadata?.kind !== 'object')) return [];
            const axes = getInlineCategoryAxes(token.metadata?.category);
            if ((!axes.isObject && !(axes.isCharacter && message.isRoomContentsLine))
                || token.metadata?.category === 'cat-shop-stock') return [];
            const keyword = formatMumeTarget(token.metadata?.context || token.content)?.replace(/^\d+\./, '');
            if (!keyword) return [];
            const scope = `${axes.family}:${axes.location}:${token.metadata?.parent || ''}`;
            return [{ messageIndex, tokenIndex, token, keyword, scope }];
        });
        if (!objects.length) { flush(); currentScope = ''; return; }
        const scope = objects[0].scope;
        if (currentScope && currentScope !== scope) flush();
        currentScope = scope;
        for (const item of objects) {
            const key = `${item.scope}\0${item.keyword.toLowerCase()}`;
            const group = groups.get(key) || [];
            group.push(item); groups.set(key, group);
        }
    });
    flush();
    return result;
}
