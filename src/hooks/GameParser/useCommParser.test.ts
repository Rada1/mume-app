// @vitest-environment jsdom
/**
 * @file useCommParser.test.ts
 * @description Unit tests for comm parser verifying strict XML requirement for comm bubbles.
 */

import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCommParser, CommParserDeps } from './useCommParser';
import { getChatMessageDetails, getChatReplyDetails } from '../../utils/chatWindowUtils';

describe('useCommParser - XML comm requirement', () => {
    const createDeps = (): CommParserDeps => ({
        pendingGmcpCommRef: { current: null },
        lastCommIdBySenderRef: { current: new Map() },
        lastCommMsgIdRef: { current: null },
        lastCommTimeRef: { current: 0 }
    });

    it('does NOT treat room descriptions containing "tell" as comm bubbles', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));

        const roomDescLine = 'The soft drip of falling water can be heard falling somewhere off in the distance. The acoustics are tricky and it is tough to tell: whence the sound came. The road continues to the east and west.';
        const parsed = result.current.parseComm(roomDescLine, roomDescLine, roomDescLine.toLowerCase());

        expect(parsed.msgType).toBe('game');
        expect(parsed.replyCommand).toBeUndefined();
        expect(parsed.replyTarget).toBeUndefined();
        expect(parsed.commSender).toBeUndefined();
    });

    it('does NOT treat non-XML text containing "tells", "says", "whispers" as comm bubbles', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));

        const testLines = [
            'An ancient inscription says: "Speak friend and enter."',
            'He whispers a secret prayer under his breath.',
            'The wind shouts across the valley.',
            'She sings a mournful melody.'
        ];

        for (const line of testLines) {
            const parsed = result.current.parseComm(line, line, line.toLowerCase());
            expect(parsed.msgType).toBe('game');
            expect(parsed.replyCommand).toBeUndefined();
        }
    });

    it('correctly detects genuine XML-wrapped communications', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));

        const tellLine = "<tell>Elrond tells you 'Welcome to Rivendell.'</tell>";
        const tellParsed = result.current.parseComm(tellLine, "Elrond tells you 'Welcome to Rivendell.'", tellLine.toLowerCase());
        expect(tellParsed.msgType).toBe('comm');
        expect(tellParsed.replyCommand).toBe('tell');
        expect(tellParsed.replyTarget).toBe('Elrond');

        const sayLine = "<say>A traveler says 'Hello there.'</say>";
        const sayParsed = result.current.parseComm(sayLine, "A traveler says 'Hello there.'", sayLine.toLowerCase());
        expect(sayParsed.msgType).toBe('comm');
        expect(tellParsed.replyCommand).toBe('tell');

        const xmlEscapedTell = "&lt;tell&gt;Gandalf tells you 'Fly, you fools!'&lt;/tell&gt;";
        const escapedParsed = result.current.parseComm(xmlEscapedTell, "Gandalf tells you 'Fly, you fools!'", xmlEscapedTell.toLowerCase());
        expect(escapedParsed.msgType).toBe('comm');
        expect(escapedParsed.replyCommand).toBe('tell');
        expect(escapedParsed.replyTarget).toBe('Gandalf');
    });

    it('preserves the ANSI colors in tell bodies', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));
        const line = "<tell>Empunr tells you: \x1b[37m'I've been attached since 2007ish but back for longer than a \x1b[92mweek since 2012ish :)'\x1b[0m</tell>";

        const parsed = result.current.parseComm(line, '', line.toLowerCase());

        expect(parsed.replyCommand).toBe('tell');
        expect(parsed.commText).toBe("\x1b[37m'I've been attached since 2007ish but back for longer than a \x1b[92mweek since 2012ish :)'");
        expect(parsed.commColor).toBeDefined();
    });

    it.each(['west', 'northwest', 'above'])('keeps yell direction %s outside the speech body', direction => {
        const { result } = renderHook(() => useCommParser(createDeps()));
        const line = `<yell><character>A Zaugurz uruk</character> yells from the ${direction} \x1b[35m'There is one!'<\/yell>`;
        const parsed = result.current.parseComm(line, '', '');
        expect(parsed).toMatchObject({
            replyCommand: 'yell', commAction: `yells from the ${direction}`,
            commText: "\x1b[35m'There is one!'"
        });
    });

    it('does not treat quoted yell text beginning with a direction as a direction label', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));
        const line = "<yell>An orc yells 'from the west!'</yell>";
        expect(result.current.parseComm(line, '', '')).toMatchObject({ commAction: 'yells', commText: "'from the west!'" });
    });

    it.each(['<character>Sauron</character>', '&lt;character&gt;Sauron&lt;/character&gt;'])(
        'separates the recipient %s from an outgoing tell body', recipient => {
            const { result } = renderHook(() => useCommParser(createDeps()));
            const line = `<tell>You tell ${recipient}: \x1b[37m'hi'\x1b[0m</tell>`;
            const parsed = result.current.parseComm(line, '', '');
            expect(parsed).toMatchObject({
                msgType: 'comm', replyCommand: 'tell', replyTarget: 'Sauron',
                commSender: 'You', commAction: 'tell Sauron', commText: "\x1b[37m'hi'"
            });

            const message = { ...parsed, id: 'outgoing-tell', timestamp: 0, type: parsed.msgType, textRaw: line, html: '' };
            expect(getChatMessageDetails(message)).toMatchObject({ sender: 'You', target: 'Sauron', isOutgoing: true });
            expect(getChatReplyDetails(message)).toEqual({ command: 'tell', target: 'Sauron' });
        }
    );

    it('leaves a quoted character tag in an outgoing tell body', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));
        const line = "<tell>You tell <character>Sauron</character> '&lt;character&gt;'</tell>";
        const parsed = result.current.parseComm(line, '', '');
        expect(parsed.commText).toBe("'&lt;character&gt;'");
    });

    it('parses untagged MUME single-quoted say lines with speaker labels as comm bubbles', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));

        const sayLine = "Bokéh (lead) says 'mbung katempuhan'";
        const parsed = result.current.parseComm(sayLine, sayLine, sayLine.toLowerCase());
        expect(parsed).toMatchObject({
            msgType: 'comm',
            replyCommand: 'say',
            replyTarget: 'Bokéh',
            commSender: 'Bokéh (lead)',
            commAction: 'says',
            commText: "'mbung katempuhan'",
        });

        const selfSay = "You say 'beres?'";
        const selfParsed = result.current.parseComm(selfSay, selfSay, selfSay.toLowerCase());
        expect(selfParsed).toMatchObject({
            msgType: 'comm',
            replyCommand: 'say',
            commSender: 'You',
            commAction: 'say',
            commText: "'beres?'",
        });
    });

    it('keeps XML social output out of comm bubbles', () => {
        const { result } = renderHook(() => useCommParser(createDeps()));

        const socialLine = '<social>You smile viciously.</social>';
        const parsed = result.current.parseComm(socialLine, 'You smile viciously.', socialLine.toLowerCase());

        expect(parsed.msgType).toBe('game');
        expect(parsed.isSocial).toBe(true);
        expect(parsed.replyCommand).toBeUndefined();
    });
});
