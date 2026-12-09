/**
 * @file useCommParser.ts
 * @description Parses XML-tagged communication lines for comm bubbles.
 */

import { useCallback } from 'react';
import { MessageType } from '../../types';

export interface CommParserDeps {
    pendingGmcpCommRef?: React.MutableRefObject<{ sender: string; chan: string; msg?: string } | null>;
    lastCommIdBySenderRef?: React.MutableRefObject<Map<string, string>>;
    lastCommMsgIdRef?: React.MutableRefObject<string | null>;
    lastCommTimeRef?: React.MutableRefObject<number>;
}

const FALLBACK_COMM_COLORS: Record<string, string> = {
    tell: 'var(--ansi-bright-green, #44ff70)',
    say: 'var(--ansi-bright-cyan, #38bdf8)',
    ask: 'var(--ansi-bright-cyan, #38bdf8)',
    yell: 'var(--ansi-bright-magenta, #c084fc)',
    shout: 'var(--ansi-bright-magenta, #fb7185)',
    whisper: 'var(--ansi-bright-magenta, #a78bfa)',
    narrate: 'var(--ansi-bright-yellow, #f5f749)',
    pray: 'var(--ansi-bright-yellow, #facc15)',
    sing: 'var(--ansi-bright-magenta, #f0abfc)',
    song: 'var(--ansi-bright-magenta, #f0abfc)',
    group: 'var(--ansi-bright-cyan, #38bdf8)',
};

const stripStatusTags = (text: string): string => text
    .replace(/<\/?status(?:\s+[^>]*)?>/gi, '')
    .replace(/&lt;\/?status(?:\s+[^&]*?)?&gt;/gi, '');

// The server puts the recipient in a character element before the quoted tell.
const taggedTellRecipient = /^(?:\x1b\[[0-9;]*m|\s)*(?:<|&lt;)(character|player)(?:\s+[^>]*?)?(?:>|&gt;)(.+?)(?:<\/|&lt;\/)\1(?:>|&gt;)\s*[:,]?\s*/i;

export function useCommParser(deps: CommParserDeps) {
    const parseComm = useCallback((line: string, _textOnly: string, _lower: string) => {
        let replyTarget: string | undefined;
        let replyCommand: string | undefined;
        let commSender: string | undefined;
        let commAction: string | undefined;
        let commText: string | undefined;
        let commColor: string | undefined;
        let isSocial: boolean | undefined;
        let msgType: MessageType = 'game';

        const colorNames = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

        const extractColorAtRawIndex = (rawIdx: number): string | undefined => {
            let activeColor: string | undefined;
            const ansiMatches = Array.from(line.matchAll(/\x1b\[([\d;]+)m/g));
            for (const match of ansiMatches) {
                if (match.index! > rawIdx) break;
                const codes = match[1].split(';').map(n => parseInt(n, 10));
                let isBright = codes.includes(1);
                for (const code of codes) {
                    if (code >= 30 && code <= 37) {
                        activeColor = isBright ? `var(--ansi-bright-${colorNames[code - 30]})` : `var(--ansi-${colorNames[code - 30]})`;
                    }
                    if (code >= 90 && code <= 97) {
                        activeColor = `var(--ansi-bright-${colorNames[code - 90]})`;
                    }
                    if (code === 0) {
                        activeColor = undefined;
                    }
                }
            }
            return activeColor;
        };

        const extractActiveForegroundAtRawIndex = (rawIdx: number): string | undefined => {
            let activeForeground: number[] | undefined;
            let isBold = false;
            const ansiMatches = Array.from(line.matchAll(/\x1b\[([\d;]*)m/g));
            for (const match of ansiMatches) {
                if (match.index! >= rawIdx) break;
                const codes = match[1] ? match[1].split(';').map(n => parseInt(n, 10)) : [0];
                for (let i = 0; i < codes.length; i++) {
                    const code = codes[i];
                    if (code === 0) {
                        activeForeground = undefined;
                        isBold = false;
                    } else if (code === 1) {
                        isBold = true;
                    } else if (code === 22) {
                        isBold = false;
                    } else if (code === 39) {
                        activeForeground = undefined;
                    } else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) {
                        activeForeground = isBold && code >= 30 && code <= 37 ? [1, code] : [code];
                    } else if (code === 38 && codes[i + 1] === 5 && codes[i + 2] !== undefined) {
                        activeForeground = codes.slice(i, i + 3);
                        i += 2;
                    } else if (code === 38 && codes[i + 1] === 2 && codes[i + 4] !== undefined) {
                        activeForeground = codes.slice(i, i + 5);
                        i += 4;
                    }
                }
            }
            return activeForeground ? `\x1b[${activeForeground.join(';')}m` : undefined;
        };

        const sanitizeExtractedText = (text: string): string => {
            // Strips literal garbage like line wraps, residual ANSI fragments, and carriage returns
            // specifically at the end of the line where MUME appends them.
            return text
                .replace(/[\s\r\n\x00-\x1F+-]*(?:\[0m)?[\s\r\n\x00-\x1F]*$/, '')
                .replace(/[\r\x00-\x08\x0B-\x1A\x1C-\x1F]/g, ''); // Strip all other non-ANSI control chars, PRESERVING \x1b (27)
        };

        const stripMarkup = (text: string): string => text
            .replace(/\x1b\[[0-9;]*m/g, '')
            .replace(/<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s+[^>]*)?>/g, '')
            .replace(/&gt;/gi, '>')
            .replace(/&lt;/gi, '<')
            .replace(/&amp;/gi, '&')
            .replace(/&quot;/gi, '"')
            .replace(/&apos;/gi, "'");

        const textIndexToRawIndex = (raw: string, textIdx: number): number => {
            let tIdx = 0;
            let rIdx = 0;

            while (rIdx < raw.length && tIdx < textIdx) {
                if (raw[rIdx] === '\x1b' && raw[rIdx + 1] === '[') {
                    const ansiEnd = raw.indexOf('m', rIdx);
                    if (ansiEnd !== -1) {
                        rIdx = ansiEnd + 1;
                        continue;
                    }
                }

                if (raw[rIdx] === '<') {
                    const tagEnd = raw.indexOf('>', rIdx);
                    if (tagEnd !== -1 && /^<\/?[a-zA-Z][a-zA-Z0-9_-]*/.test(raw.substring(rIdx, tagEnd + 1))) {
                        rIdx = tagEnd + 1;
                        continue;
                    }
                }

                tIdx++;
                rIdx++;
            }

            return rIdx;
        };

        const parseXmlComm = () => {
            const commTags = ['tell', 'say', 'narrate', 'shout', 'yell', 'song', 'sing', 'pray', 'whisper', 'social', 'emote'];
            const tagPattern = commTags.join('|');
            const tagMatch = line.match(new RegExp(`(?:<|&lt;)(${tagPattern})(?:\\s+[^>]*?)?(?:>|&gt;)([\\s\\S]*?)(?:<\\/|&lt;\\/)\\1(?:>|&gt;)`, 'i'));
            if (!tagMatch) {
                if (/(?:<|&lt;)(?:social|emote)(?:\s+[^>]*?)?(?:>|&gt;)/i.test(line)) {
                    isSocial = true;
                    return true;
                }
                return false;
            }

            const tag = tagMatch[1].toLowerCase();
            const innerRaw = tagMatch[2];
            const innerPlain = stripMarkup(innerRaw);
            const leadingOffset = innerPlain.search(/\S/);
            const innerText = leadingOffset === -1 ? '' : innerPlain.substring(leadingOffset).trim();
            const actionMatch = innerText.match(/^(.+?)\s+(tells?\s+the\s+group|tells? you|tells?|whispers?|says?|asks?(?:\s+you)?|exclaims?|narrates?|shouts?|yells?(?:\s+from\s+(?:the\s+)?(?:north(?:east|west)?|south(?:east|west)?|east|west|above|below))?|sings?|prays?)(?:\s+.*?|:\s*|,\s*)(.*)$/i);

            if (tag === 'social' || tag === 'emote') {
                commText = sanitizeExtractedText(innerRaw).trim() || innerText;
                commColor = extractColorAtRawIndex(tagMatch.index || 0);
                isSocial = true;
                return true;
            }

            const chanMap: Record<string, string> = { song: 'sing' };
            replyCommand = chanMap[tag] ?? tag;

            if (actionMatch && actionMatch.index !== undefined) {
                const actionStart = leadingOffset + innerText.indexOf(actionMatch[2], actionMatch[1].length);
                const textStart = leadingOffset + actionMatch[0].length - actionMatch[3].length;
                const rawActionStart = textIndexToRawIndex(innerRaw, actionStart);
                const rawTextStart = textIndexToRawIndex(innerRaw, textStart);
                const rawActionIndex = tagMatch.index + tagMatch[0].indexOf(actionMatch[2]);
                const rawInnerIndex = tagMatch[0].indexOf(innerRaw);
                const rawBody = innerRaw.substring(rawTextStart);
                const isOutgoingTell = tag === 'tell' && /^you$/i.test(actionMatch[1]) && /^tell$/i.test(actionMatch[2]);
                const recipientMarkup = isOutgoingTell ? rawBody.match(taggedTellRecipient) : null;
                const recipient = recipientMarkup ? stripMarkup(recipientMarkup[2]).trim() : '';
                const recipientLength = recipient && recipientMarkup ? recipientMarkup[0].length : 0;
                const rawBodyIndex = tagMatch.index + rawInnerIndex + rawTextStart + recipientLength;

                replyTarget = recipient || actionMatch[1].trim();
                commSender = sanitizeExtractedText(innerRaw.substring(0, rawActionStart)).trim();
                commAction = recipient ? `${actionMatch[2]} ${recipient}` : actionMatch[2];
                const bodyText = sanitizeExtractedText(rawBody.substring(recipientLength)).trim();
                commText = `${extractActiveForegroundAtRawIndex(rawBodyIndex) || ''}${bodyText}`;
                commColor = extractColorAtRawIndex(rawActionIndex >= tagMatch.index ? rawActionIndex : line.length) || extractColorAtRawIndex(line.length);
                if (!commColor) {
                    commColor = FALLBACK_COMM_COLORS[tag];
                }
                if (/^tells?\s+the\s+group$/i.test(commAction)) {
                    replyCommand = 'group';
                    replyTarget = undefined;
                }
            } else {
                // Wrapped prose without a parsed speaker/action stays a
                // normal game line instead of an incomplete comm bubble.
                replyCommand = undefined;
                replyTarget = undefined;
                commSender = undefined;
                commAction = undefined;
                commText = innerText;
                commColor = extractColorAtRawIndex(tagMatch.index) || FALLBACK_COMM_COLORS[tag];
            }
            return true;
        };

        const parseUntaggedSay = () => {
            const plain = stripMarkup(line);
            const leadingOffset = plain.search(/\S/);
            if (leadingOffset === -1) return false;
            const trimmed = plain.substring(leadingOffset).trim();
            // MUME say lines always quote speech in single quotes (e.g. "Bokéh (lead) says 'hi'").
            // Exclude prose sentences starting with articles/pronouns unless XML-tagged.
            const sayMatch = trimmed.match(/^(.+?)\s+(says?(?:\s+in\s+[a-zA-Z'-]+)?)\s*[:,]?\s*('[\s\S]+')$/);
            if (!sayMatch) return false;
            const speaker = sayMatch[1].trim();
            if (/^(?:a|an|the|he|she|it|this|that|these|those|there|someone|something)\b/i.test(speaker)) return false;

            const actionStart = leadingOffset + trimmed.indexOf(sayMatch[2], sayMatch[1].length);
            const textStart = leadingOffset + sayMatch[0].length - sayMatch[3].length;
            const rawActionStart = textIndexToRawIndex(line, actionStart);
            const rawTextStart = textIndexToRawIndex(line, textStart);

            replyCommand = 'say';
            replyTarget = speaker.replace(/\s*\([^)]*\)\s*$/, '').trim() || speaker;
            commSender = sanitizeExtractedText(line.substring(0, rawActionStart)).trim();
            commAction = sayMatch[2];
            const bodyText = sanitizeExtractedText(line.substring(rawTextStart)).trim();
            commText = `${extractActiveForegroundAtRawIndex(rawTextStart) || ''}${bodyText}`;
            commColor = extractColorAtRawIndex(rawActionStart) || FALLBACK_COMM_COLORS.say;
            return true;
        };

        if (!parseXmlComm()) {
            parseUntaggedSay();
        }
        if (commText) commText = stripStatusTags(commText);

        // Social/emote tags are game output, not conversations. Keep isSocial
        // for log grouping, but only real replyable channels become comm bubbles.
        if (replyCommand) {
            msgType = 'comm';
        }

        return {
            isSuppressed: false,
            msgType,
            replyTarget,
            replyCommand,
            commSender,
            commAction,
            commText,
            commColor,
            isSocial,
            lastCommMsgIdRef: deps.lastCommMsgIdRef,
            lastCommTimeRef: deps.lastCommTimeRef,
            lastCommIdBySenderRef: deps.lastCommIdBySenderRef
        };
    }, [deps.lastCommIdBySenderRef, deps.lastCommMsgIdRef, deps.lastCommTimeRef]);

    return { parseComm };
}
