/** @file promptBufferTokens.ts - Mark the known buffer in a prompt as its room occupant. */
import type { GmcpOccupant, Token } from '../types';
import { normalizeOccupantType } from '../services/classification/normalizeOccupantType';
import { getOccupantCommandKeyword } from './occupantKeywordUtils';
import { parsePromptLayout } from './promptLineFormat';

// --- Buffer identity ---
const normalize = (value: string) => value.trim().replace(/^[*-]+|[*-]+$/g, '').replace(/^(?:a|an|the)\s+/i, '').toLowerCase();
export const markPromptBuffer = (tokens: Token[], bufferName: string | null | undefined, opponentName: string | null | undefined, occupants: GmcpOccupant[]): Token[] => {
    if (!bufferName || !tokens.length) return tokens;
    const text = tokens.map(token => token.content).join('');
    const layout = parsePromptLayout(text, opponentName, bufferName);
    const condition = layout.conditions.find(item => item.owner === 'buffer');
    if (layout.bufferStartIndex === null || !condition) return tokens;
    const rawName = text.slice(layout.bufferStartIndex, condition.colonIndex);
    const name = rawName.trim();
    const candidates = occupants.filter(occupant => [occupant.name, occupant.short, occupant.shortdesc, occupant.desc, occupant._visibleRoomLabel].some(value => value && normalize(value) === normalize(name)));
    if (candidates.length !== 1) return tokens;
    const occupant = candidates[0];
    const type = normalizeOccupantType(occupant)?.toLowerCase();
    if (!type || !['ally', 'enemy', 'neutral', 'npc'].includes(type)) return tokens;
    const category = `cat-${type}`;
    const start = layout.bufferStartIndex + rawName.length - rawName.trimStart().length;
    const end = start + name.length;
    const result: Token[] = [];
    let offset = 0;
    let inserted = false;
    for (const token of tokens) {
        const tokenStart = offset; const tokenEnd = offset + token.content.length; offset = tokenEnd;
        if (tokenEnd <= start || tokenStart >= end) { result.push(token); continue; }
        if (tokenStart < start) result.push({ ...token, content: token.content.slice(0, start - tokenStart) });
        if (!inserted) {
            result.push({ type: 'entity', content: name, entityId: `prompt-buffer:${occupant.id ?? normalize(name)}`, metadata: {
                category, kind: type, context: getOccupantCommandKeyword(occupant, name), action: 'menu', occupantId: occupant.id,
            } });
            inserted = true;
        }
        if (tokenEnd > end) result.push({ ...token, content: token.content.slice(end - tokenStart) });
    }
    return result;
};
