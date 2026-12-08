/** @file Identifies inspection responses for transcript styling. */

import { isContainerInspectionHeader } from '../objects/containerInspectionContext';
import { stripAnsiControlSequences } from './ansi';
import { parseWhereScanPlayers } from '../services/parser/whereScan';
import type { Message, Token } from '../types';

// --- Logic Section ---

export type InspectionRow = 'single' | 'start' | 'middle' | 'end' | 'blank';
const itemLine = /^(?:an?|the|some|\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-–‑](?:one|two|three|four|five|six|seven|eight|nine))?)\s+/i;
const responseLineTypes = new Set<string>(['game', 'snoop', 'inventory-list', 'equipment-list', 'info', 'status-event', 'where-list']);
const practiceTableHeading = /^Skill\s*\/\s*Spell\s+Knowledge\s+Difficulty\s+Class\b/i;
const groupTableHeading = /^Group\s+Member\s+Hits\s+Mana\s+Moves\s+State\s+Room\b/i;
const whereMarker = /^\[where\]$/i;
const whereTableHeading = /^Player\s+Distance\s+Direction\s+Room\b/i;
const emptyWhere = /^(?:no-?one|nobody)(?: is)? (?:nearby|around)\.?$/i;
const infoHeading = /^(?:You are an? (?:male|female)\b|You are (?:.+ )?a level\b|[^,]+,\s*a level\s+\d+|Character (?:name:|information for\b))/i;
const infoRow = /^(?:You are (?:\d+ years?\b|\w+ feet\b|welcome\b|(?:not )?wearing\b|a firm believer\b)|You have (?:played\b|[\d,]+(?:\/\d+)?\s+(?:hits?|gold|silver|copper)\b)|You will (?:be understood|climb|flee)\b|You chose to ascend\b|Your (?:equipment weighs|base abilities|mood is)\b|This ranks you\b|Perception:|Alertness:|Offensive Bonus:|Character (?:name:|information for\b))/i;
const statHeading = /^(?:\[stat\]$|OB:\s*-?\d+%?,\s*DB:\s*-?\d+%?,\s*PB:)/i;
const statRow = /^(?:OB:|Gold:|Needed:|Affected by:|[-*]\s+\S)/i;
const practiceTableRow = /^\S.*?\s{2,}(?:not learned|unlearned|awful|bad|poor|fair|average|good|very good|excellent|superb|perfect)\s{2,}\S/i;
const groupTableRow = /^\S.*?\s+\d+\s*\/\s*\d+\s+(?:\d+\s*\/\s*\d+\b|[-?])/;
const tableRule = /^[-_=─━—]{3,}$/;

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

function isBlank(message: Message): boolean {
    return Boolean(message.isSpacer || message.isEmpty || !(message.textOnly ?? message.textRaw).trim());
}

function getDisplayText(message: Message): string {
    return message.tokens?.length ? message.tokens.map(token => token.content).join('') : message.textOnly ?? message.textRaw;
}

function joinContinuation(item: Message, continuation: Message): Message {
    const suffix = getDisplayText(continuation).trimStart();
    const textOnly = `${getDisplayText(item).trimEnd()} ${suffix}`;
    const tokens: Token[] | undefined = item.tokens?.length
        ? [...item.tokens, { type: 'text', content: ` ${suffix}` }]
        : undefined;
    return {
        ...item,
        textOnly,
        textRaw: textOnly,
        html: `${item.html.trimEnd()} ${continuation.html.replace(/^(?:\s|&nbsp;)+/, '')}`,
        tokens
    };
}

export function buildLogInspectionDisplay(messages: Message[]) {
    const rows = new Map<string, InspectionRow>();
    const widths = new Map<string, number>();
    const gearRows = new Set<string>();
    const characterRows = new Set<string>();
    const merged = new Map<string, Message>();
    const continuations = new Set<string>();
    let heading = -1;
    let lastItem = -1;
    let table: 'practice' | 'group' | 'info' | 'stat' | 'where' | undefined;

    function finish(): void {
        if (heading === -1) return;
        const end = Math.max(heading, lastItem);
        let columns = 0;
        for (let index = heading; index <= end; index++) {
            const message = messages[index];
            if (isBlank(message) || continuations.has(message.id)) {
                rows.set(message.id, 'blank');
                continue;
            }
            const row = index === heading ? (index === end ? 'single' : 'start') : (index === end ? 'end' : 'middle');
            rows.set(message.id, row);
            for (const line of getDisplayText(merged.get(message.id) ?? message).split('\n')) {
                let length = 0;
                for (const character of line) length += character === '\t' ? 8 - length % 8 : 1;
                columns = Math.max(columns, length);
            }
        }
        for (let index = heading; index <= end; index++) {
            widths.set(messages[index].id, Math.max(68, columns + 2));
            if (!table) gearRows.add(messages[index].id);
            if (table === 'info' || table === 'stat') characterRows.add(messages[index].id);
        }
    }

    messages.forEach((message, index) => {
        const text = stripAnsiControlSequences(message.textOnly ?? getDisplayText(message)).trim();
        const isGroupHeading = groupTableHeading.test(text);
        const isGroupRow = table === 'group' && (groupTableRow.test(text) || tableRule.test(text));
        // Group columns are still a table when generic log routing infers room or combat context.
        const isGroupOutput = (isGroupHeading || isGroupRow) && (responseLineTypes.has(message.type) || message.type === 'combat') &&
            !message.isComm && !message.isSocial && !message.isRoomName && !message.movementEvent;
        const eligible = isResponseLine(message) || isGroupOutput;
        const nextTable = practiceTableHeading.test(text) ? 'practice'
            : isGroupHeading ? 'group'
            : whereMarker.test(text) || whereTableHeading.test(text) ? 'where'
            : statHeading.test(text) ? 'stat'
            : infoHeading.test(text) ? 'info'
            : undefined;
        const sameSource = heading !== -1 && Boolean(message.isSnoop) === Boolean(messages[heading].isSnoop);
        const continuesStat = nextTable === 'stat' && table === 'stat' && sameSource && !/^\[stat\]$/i.test(text);
        const continuesWhere = nextTable === 'where' && table === 'where' && sameSource && !whereMarker.test(text);
        if (eligible && ((nextTable && !continuesStat && !continuesWhere) || isInspectionHeading(text))) {
            finish();
            heading = index;
            lastItem = -1;
            table = nextTable;
            return;
        }
        if (heading === -1) return;

        if (message.isSpacer || (eligible && sameSource && isBlank(message))) return;
        const item = message.tokens?.some(token => token.type === 'entity' &&
            (token.metadata?.location === 'container' || token.metadata?.location === 'carried' ||
                token.metadata?.location === 'worn' || token.metadata?.category === 'cat-container-item' ||
                token.metadata?.category === 'cat-inventory-object' || token.metadata?.category === 'cat-worn-object'));
        const gearRow = item || /^<[^>]+>\s+|^(?:it is empty|nothing)\.?$/i.test(text) ||
            (itemLine.test(text) && !/[.!?]$/.test(text));
        const previous = messages[lastItem];
        const continuation = previous && (
            /^\s{2,}\S/.test(message.textOnly ?? '') || /^\s{2,}\S/.test(message.textRaw) ||
            (/^\w+[.!]?$/.test(text) && /;\s*it glows\s*$/i.test(previous.textOnly ?? previous.textRaw))
        );
        const tableRow = tableRule.test(text) ||
            (table === 'practice' ? practiceTableRow.test(text)
                : table === 'group' ? groupTableRow.test(text)
                : table === 'where' ? whereTableHeading.test(text) || emptyWhere.test(text) || parseWhereScanPlayers([text]).length > 0
                : table === 'info' ? infoRow.test(text)
                : statRow.test(text));
        if (eligible && sameSource && (table ? tableRow : gearRow || continuation)) {
            if (!table && !gearRow && continuation) {
                merged.set(previous.id, joinContinuation(merged.get(previous.id) ?? previous, message));
                continuations.add(message.id);
                return;
            }
            lastItem = index;
            return;
        }

        finish();
        heading = -1;
        lastItem = -1;
        table = undefined;
    });
    finish();
    return {
        rows,
        widths,
        gearRows,
        characterRows,
        visibleMessages: rows.size
            ? messages.filter(message => rows.get(message.id) !== 'blank' && !continuations.has(message.id))
                .map(message => merged.get(message.id) ?? message)
            : messages,
    };
}
