/**
 * @file roomDescriptionCollapse.ts
 * @description Helpers for detecting, previewing, and collapsing room descriptions in the message log.
 */

import type { Message } from '../types';

// --- Logic Section: Detection & Preview ---

const ROOM_DESC_MARKER = '<div class="room-desc-line">';

export function hasMergedRoomDescription(html?: string): boolean {
    return Boolean(html && html.includes(ROOM_DESC_MARKER));
}

const PREVIEW_CACHE_LIMIT = 512;
const previewCache = new Map<string, string>();
const plainMessageTextCache = new WeakMap<Message, string>();

function decodeHtmlEntities(text: string): string {
    if (!text.includes('&')) return text;
    return text
        .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
        .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'");
}

/**
 * Extracts a single-line plain-text preview from merged `<div class="room-desc-line">` blocks.
 * Joining description lines with spaces lets CSS `text-overflow: ellipsis` cleanly fill one line
 * at any viewport width without breaking mid-word.
 */
export function extractRoomDescriptionPreview(html: string): string {
    const cached = previewCache.get(html);
    if (cached !== undefined) return cached;
    const startIdx = html.indexOf(ROOM_DESC_MARKER);
    if (startIdx === -1) return '';
    const descHtml = html.slice(startIdx);
    const plain = decodeHtmlEntities(
        descHtml
            .replace(/<\/div>/gi, ' ')
            .replace(/<[^>]+>/g, '')
    );
    const result = plain.replace(/\s+/g, ' ').trim();
    if (previewCache.size >= PREVIEW_CACHE_LIMIT) previewCache.clear();
    previewCache.set(html, result);
    return result;
}

function extractPlainMessageText(msg: Message): string {
    const cached = plainMessageTextCache.get(msg);
    if (cached !== undefined) return cached;
    const raw = (msg.textOnly || msg.textRaw || '').replace(/\x1b\[[0-9;]*m/g, '');
    const result = decodeHtmlEntities(raw).replace(/\s+/g, ' ').trim();
    plainMessageTextCache.set(msg, result);
    return result;
}

// --- Logic Section: Display Projection ---

export interface CollapsibleRoomDisplayResult {
    visibleMessages: Message[];
    roomDescriptionPreviews: Map<string, string>;
    roomsWithContents: Set<string>;
}

/**
 * Computes the visible message list and per-room description preview map.
 * Supports both merged `<div class="room-desc-line">` descriptions on the room-name message
 * and unmerged room-description rows (plus surrounding blank spacing lines) inside a room block
 * before room contents begin.
 */
export function buildCollapsibleRoomDisplay(
    messages: Message[],
    collapseDescriptions: boolean,
    omitEmptyBeforeContents = false
): CollapsibleRoomDisplayResult {
    const visibleMessages: Message[] = [];
    const roomDescriptionPreviews = new Map<string, string>();
    const roomsWithContents = new Set<string>();

    let i = 0;
    while (i < messages.length) {
        const msg = messages[i];
        if (!msg.isRoomName) {
            if (!(msg.suppressArrivalRoomText && (msg.isRoomBlock || msg.type === 'room-description' || msg.type === 'room-exits'))) visibleMessages.push(msg);
            i++;
            continue;
        }

        const mergedPreview = hasMergedRoomDescription(msg.html)
            ? extractRoomDescriptionPreview(msg.html)
            : '';

        const preContentsRows: Message[] = [];
        const unmergedDescParts: string[] = [];
        let j = i + 1;
        while (j < messages.length) {
            const next = messages[j];
            const isUnmergedDescRow = next.type === 'room-description';
            const isSnoopedDescription = Boolean(msg.isSnoop && next.isSnoop && isUnmergedDescRow);
            const hasEntityToken = Boolean(next.tokens?.some(t => t.type === 'entity'));
            if (
                next.isRoomName ||
                (!next.isRoomBlock && !isSnoopedDescription) ||
                next.isRoomContentsLine ||
                hasEntityToken ||
                (!isUnmergedDescRow && !next.isEmpty) ||
                next.type === 'prompt' ||
                next.type === 'user' ||
                next.type === 'snoop-command'
            ) {
                break;
            }
            preContentsRows.push(next);
            if (!next.isEmpty) {
                const text = extractPlainMessageText(next);
                if (text) unmergedDescParts.push(text);
            }
            j++;
        }

        const unmergedPreview = unmergedDescParts.join(' ').replace(/\s+/g, ' ').trim();
        const combinedPreview = [mergedPreview, unmergedPreview].filter(Boolean).join(' ').trim();

        if (combinedPreview) {
            roomDescriptionPreviews.set(msg.id, combinedPreview);
        }
        if (messages[j]?.isRoomContentsLine && messages[j].roomSection !== 'exits') {
            roomsWithContents.add(msg.id);
        }

        if (!msg.suppressArrivalRoomText) visibleMessages.push(msg);

        const collapsed = Boolean(combinedPreview) && collapseDescriptions;
        const emptyBeforeContents = omitEmptyBeforeContents && !combinedPreview && Boolean(messages[j]?.isRoomContentsLine)
            && preContentsRows.every(row => row.isEmpty || row.isSpacer);
        if (!collapsed && !emptyBeforeContents) {
            for (const row of preContentsRows) {
                if (!(msg.suppressArrivalRoomText && (row.type === 'room-description' || row.isEmpty || row.isSpacer))) visibleMessages.push(row);
            }
        }

        i = j;
    }

    return { visibleMessages, roomDescriptionPreviews, roomsWithContents };
}
