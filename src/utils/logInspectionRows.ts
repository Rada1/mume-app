/** @file Identifies inspection responses for transcript styling. */

import { isContainerInspectionHeader } from '../objects/containerInspectionContext';
import { stripAnsiControlSequences } from './ansi';
import { parseWhereScanPlayers } from '../services/parser/whereScan';
import type { Message, Token } from '../types';

// --- Logic Section ---

export type InspectionRow = 'single' | 'start' | 'middle' | 'end' | 'blank';
export type InspectionTableKind = 'practice' | 'group' | 'info' | 'stat' | 'where';
const itemLine = /^(?:an?|the|some|\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-–‑](?:one|two|three|four|five|six|seven|eight|nine))?)\s+/i;
const responseLineTypes = new Set<string>(['game', 'snoop', 'inventory-list', 'equipment-list', 'info', 'status-event', 'where-list']);
const practiceTableHeading = /^Skill\s*\/\s*Spell\s+Knowledge\s+Difficulty\s+Class\b/i;
const groupTableHeading = /^Group\s+Member\s+Hits\s+Mana\s+Moves\s+State\s+Room\b/i;
const whereMarker = /^\[where\]$/i;
const whereTableHeading = /^Player\s+Distance\s+Direction\s+Room\b/i;
const emptyWhere = /^(?:no-?one|nobody)(?: is)? (?:nearby|around)\.?$/i;
const infoHeading = /^(?:You are an? (?:male|female)\b|You are (?:.+ )?a level\b|[^,]+,\s*a level\s+\d+|Character (?:name:|information for\b))/i;
const statHeading = /^(?:\[stat\]$|OB:\s*-?\d+%?,\s*DB:\s*-?\d+%?,\s*PB:)/i;
const statRow = /^(?:OB:|Gold:|Needed:|Affected by:|[-*]\s+\S)/i;
const practiceTableRow = /^\S.*?\s{2,}(?:not learned|unlearned|awful|bad|poor|fair|average|good|very good|excellent|superb|perfect)\s{2,}\S/i;
const groupTableRow = /^\S.*?\s+\d+\s*\/\s*\d+\s+(?:\d+\s*\/\s*\d+\b|[-?])/;
const tableRule = /^[-_=─━—]{3,}$/;
const unlinedGearHeading = /^(?:you are (?:carrying|using|equipped with)|your inventory contains)\b/i;

interface ClassifiedInspectionLine {
    text: string;
    columns: number;
    blank: boolean;
    eligible: boolean;
    isGroupHeading: boolean;
    isGroupRowCandidate: boolean;
    isGroupOutputBase: boolean;
    nextTable: InspectionTableKind | undefined;
    isInspectionHead: boolean;
    isStatMarkerOnly: boolean;
    isWhereMarkerOnly: boolean;
    isGearRow: boolean;
    isTableRule: boolean;
    isPracticeRow: boolean;
    isGroupTableRow: boolean;
    isWhereRow: boolean;
    isStatRow: boolean;
    isUnlinedGearHeading: boolean;
    hasLeadingIndent: boolean;
    glowTailCandidate: boolean;
}

const classifiedCache = new WeakMap<Message, ClassifiedInspectionLine>();
const joinedCache = new WeakMap<Message, WeakMap<Message, Message>>();

function isInspectionHeading(text: string): boolean {
    return /^(?:you are (?:carrying|using|equipped with)|your inventory contains)\s*(?::|\.{3}|nothing\b|$)/i.test(text) ||
        (/^in /i.test(text) && isContainerInspectionHeader(text)) ||
        /^when you look in(?:side)?\s+.+:/i.test(text);
}

function isResponseLine(message: Message): boolean {
    return responseLineTypes.has(message.type) && !message.isComm && !message.isCombat &&
        !message.isRoomName && !message.isRoomBlock && !message.isRoomContentsLine &&
        !message.movementEvent && !message.isSocial;
}

function getDisplayText(message: Message): string {
    return message.tokens?.length ? message.tokens.map(token => token.content).join('') : message.textOnly ?? message.textRaw;
}

function computeColumns(text: string): number {
    let columns = 0;
    for (const line of text.split('\n')) {
        let length = 0;
        for (const character of line) length += character === '\t' ? 8 - length % 8 : 1;
        columns = Math.max(columns, length);
    }
    return columns;
}

function classifyInspectionLine(message: Message): ClassifiedInspectionLine {
    const cached = classifiedCache.get(message);
    if (cached) return cached;

    const displayText = getDisplayText(message);
    const text = stripAnsiControlSequences(message.textOnly ?? displayText).trim();
    const blank = Boolean(message.isSpacer || message.isEmpty || !(message.textOnly ?? message.textRaw).trim());
    const isGroupHeading = groupTableHeading.test(text);
    const isPracticeHeading = practiceTableHeading.test(text);
    const isWhereMarkerOnly = whereMarker.test(text);
    const isWhereHeading = whereTableHeading.test(text);
    const isStatHead = statHeading.test(text);
    const isInfoHead = infoHeading.test(text);
    const isTableRule = tableRule.test(text);
    const isGroupTableRow = groupTableRow.test(text);
    const eligible = isResponseLine(message);
    const isGroupOutputBase = (responseLineTypes.has(message.type) || message.type === 'combat') &&
        !message.isComm && !message.isSocial && !message.isRoomName && !message.movementEvent;
    const nextTable: InspectionTableKind | undefined = isPracticeHeading ? 'practice'
        : isGroupHeading ? 'group'
        : isWhereMarkerOnly || isWhereHeading ? 'where'
        : isStatHead ? 'stat'
        : isInfoHead ? 'info'
        : undefined;
    const item = Boolean(message.tokens?.some(token => token.type === 'entity' &&
        (token.metadata?.location === 'container' || token.metadata?.location === 'carried' ||
            token.metadata?.location === 'worn' || token.metadata?.category === 'cat-container-item' ||
            token.metadata?.category === 'cat-inventory-object' || token.metadata?.category === 'cat-worn-object')));
    const isGearRow = item || /^<[^>]+>\s+|^(?:it is empty|nothing)\.?$/i.test(text) ||
        (itemLine.test(text) && !/[.!?]$/.test(text));
    const entry: ClassifiedInspectionLine = {
        text,
        columns: computeColumns(displayText),
        blank,
        eligible,
        isGroupHeading,
        isGroupRowCandidate: isGroupTableRow || isTableRule,
        isGroupOutputBase,
        nextTable,
        isInspectionHead: isInspectionHeading(text),
        isStatMarkerOnly: /^\[stat\]$/i.test(text),
        isWhereMarkerOnly,
        isGearRow,
        isTableRule,
        isPracticeRow: practiceTableRow.test(text),
        isGroupTableRow,
        isWhereRow: isWhereHeading || emptyWhere.test(text) || parseWhereScanPlayers([text]).length > 0,
        isStatRow: statRow.test(text),
        isUnlinedGearHeading: unlinedGearHeading.test(text),
        hasLeadingIndent: /^\s{2,}\S/.test(message.textOnly ?? '') || /^\s{2,}\S/.test(message.textRaw),
        glowTailCandidate: /^\w+[.!]?$/.test(text),
    };
    classifiedCache.set(message, entry);
    return entry;
}

function joinContinuation(item: Message, continuation: Message): Message {
    let byCont = joinedCache.get(item);
    if (byCont) {
        const existing = byCont.get(continuation);
        if (existing) return existing;
    } else {
        byCont = new WeakMap();
        joinedCache.set(item, byCont);
    }
    const suffix = getDisplayText(continuation).trimStart();
    const textOnly = `${getDisplayText(item).trimEnd()} ${suffix}`;
    const tokens: Token[] | undefined = item.tokens?.length
        ? [...item.tokens, { type: 'text', content: ` ${suffix}` }]
        : undefined;
    const merged: Message = {
        ...item,
        textOnly,
        textRaw: textOnly,
        html: `${item.html.trimEnd()} ${continuation.html.replace(/^(?:\s|&nbsp;)+/, '')}`,
        tokens
    };
    byCont.set(continuation, merged);
    return merged;
}

export function buildLogInspectionDisplay(messages: Message[]) {
    const rows = new Map<string, InspectionRow>();
    const widths = new Map<string, number>();
    const gearRows = new Set<string>();
    const characterRows = new Set<string>();
    const unlinedRows = new Set<string>();
    const merged = new Map<string, Message>();
    const continuations = new Set<string>();
    const infoList: ClassifiedInspectionLine[] = new Array(messages.length);
    for (let i = 0; i < messages.length; i++) infoList[i] = classifyInspectionLine(messages[i]);

    let heading = -1;
    let lastItem = -1;
    let table: InspectionTableKind | undefined;

    function finish(): void {
        if (heading === -1) return;
        const end = Math.max(heading, lastItem);
        let columns = 0;
        for (let index = heading; index <= end; index++) {
            const message = messages[index];
            const info = infoList[index];
            if (info.blank || continuations.has(message.id)) {
                rows.set(message.id, 'blank');
                continue;
            }
            const row = index === heading ? (index === end ? 'single' : 'start') : (index === end ? 'end' : 'middle');
            rows.set(message.id, row);
            const mergedMsg = merged.get(message.id);
            columns = Math.max(columns, mergedMsg ? computeColumns(getDisplayText(mergedMsg)) : info.columns);
        }
        const headingUnlined = infoList[heading].isUnlinedGearHeading;
        const isUnlinedTable = table === 'info' || table === 'stat' || table === 'group' || headingUnlined;
        const isCharTable = table === 'info' || table === 'stat';
        const width = Math.max(68, columns + 2);
        for (let index = heading; index <= end; index++) {
            const id = messages[index].id;
            widths.set(id, width);
            if (!table) gearRows.add(id);
            if (isCharTable) characterRows.add(id);
            if (isUnlinedTable) unlinedRows.add(id);
        }
    }

    for (let index = 0; index < messages.length; index++) {
        const message = messages[index];
        const info = infoList[index];
        const isGroupRow = table === 'group' && info.isGroupRowCandidate;
        const isGroupOutput = (info.isGroupHeading || isGroupRow) && info.isGroupOutputBase;
        const eligible = info.eligible || isGroupOutput;
        const nextTable = info.nextTable;
        const sameSource = heading !== -1 && Boolean(message.isSnoop) === Boolean(messages[heading].isSnoop);
        const continuesStat = nextTable === 'stat' && table === 'stat' && sameSource && !info.isStatMarkerOnly;
        const continuesWhere = nextTable === 'where' && table === 'where' && sameSource && !info.isWhereMarkerOnly;
        const continuesInfo = nextTable === 'info' && table === 'info' && sameSource;
        if (eligible && ((nextTable && !continuesStat && !continuesWhere && !continuesInfo) || info.isInspectionHead)) {
            finish();
            heading = index;
            lastItem = -1;
            table = nextTable;
            continue;
        }
        if (heading === -1) continue;

        if (message.isSpacer || (eligible && sameSource && info.blank)) continue;
        const previous = lastItem >= 0 ? messages[lastItem] : undefined;
        const continuation = Boolean(previous && (
            info.hasLeadingIndent ||
            (info.glowTailCandidate && /;\s*it glows\s*$/i.test(previous.textOnly ?? previous.textRaw))
        ));
        const tableRow = info.isTableRule ||
            (table === 'practice' ? info.isPracticeRow
                : table === 'group' ? info.isGroupTableRow
                : table === 'where' ? info.isWhereRow
                : table === 'info' ? true
                : info.isStatRow);
        if (eligible && sameSource && (table ? tableRow : info.isGearRow || continuation)) {
            if (!table && !info.isGearRow && continuation && previous) {
                merged.set(previous.id, joinContinuation(merged.get(previous.id) ?? previous, message));
                continuations.add(message.id);
                continue;
            }
            lastItem = index;
            continue;
        }

        finish();
        heading = -1;
        lastItem = -1;
        table = undefined;
    }
    finish();
    return {
        rows,
        widths,
        gearRows,
        characterRows,
        unlinedRows,
        visibleMessages: rows.size
            ? messages.filter(message => rows.get(message.id) !== 'blank' && !continuations.has(message.id))
                .map(message => merged.get(message.id) ?? message)
            : messages,
    };
}
