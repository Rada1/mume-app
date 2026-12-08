/**
 * @file chatWindowUtils.test.ts
 * @description Verifies communication echoes and readable terminal transcript headings.
 */

import { describe, expect, it } from 'vitest';
import { CHAT_PARLEY_CHANNELS, getChatTranscriptPhrase, getWhoPlayerNames, parseOutgoingChatCommand, getChatChannelColor, getChatMessageDetails, getChatTargetSuggestions, normalizeChatChannel } from './chatWindowUtils';

// --- Logic Section ---

describe('chat transcript', () => {
    it('uses the requested colors for whisper and pray', () => {
        expect(getChatChannelColor('whisper')).toBe('#78BDE8');
        expect(getChatChannelColor('pray')).toContain('white');
    });
    it('recognizes prompted outgoing tells and preserves their recipient', () => {
        const details = parseOutgoingChatCommand('P8>tell Sauron I am heading east');
        expect(details).toMatchObject({ channel: 'tell', target: 'Sauron', text: 'I am heading east', isOutgoing: true });
        expect(getChatTranscriptPhrase(details!)).toBe('You tell Sauron:');
    });

    it('labels received and outgoing communication in game language', () => {
        expect(getChatTranscriptPhrase({ channel: 'tell', sender: 'Sauron', text: 'Wait.', isOutgoing: false })).toBe('Sauron tells you:');
        expect(getChatTranscriptPhrase({ channel: 'say', sender: 'You', text: 'Hello.', isOutgoing: true })).toBe('You say:');
        expect(getChatTranscriptPhrase({ channel: 'group', sender: 'Thalion', text: 'Ready.', isOutgoing: false })).toBe('Thalion tells the group:');
    });

    it('assigns distinct colors to communication channels', () => {
        expect(getChatChannelColor('tell')).toBe('#6FC9A6');
        expect(getChatChannelColor('say')).toBe('#78BDE8');
        expect(getChatChannelColor('act')).toBe('#78BDE8');
        expect(getChatChannelColor('emote')).toBe('#78BDE8');
        expect(getChatChannelColor('yell')).toBe('#C6A0F6');
        expect(getChatChannelColor('shout')).toBe('#C6A0F6');
        expect(getChatChannelColor('whisper')).toBe('#78BDE8');
        expect(getChatChannelColor('narrate')).toBe('#F2D06B');
        expect(getChatChannelColor('pray')).toContain('white');
        expect(getChatChannelColor('sing')).toBe('#C6A0F6');
        expect(getChatChannelColor('group')).toBe(getChatChannelColor('tell'));
        expect(CHAT_PARLEY_CHANNELS).not.toContain('group');
        expect(normalizeChatChannel('tell group')).toBe('tell');
        expect(getChatTargetSuggestions([])).toContainEqual({ key:'tell-group', label:'Group', value:'group', meta:'target' });
    });

    it('extracts color in getChatMessageDetails from commColor or falls back to channel', () => {
        const tellMsg: any = {
            id: 'm1',
            type: 'comm',
            isComm: true,
            replyCommand: 'tell',
            commSender: 'Sauron',
            commText: 'I think you are confused, nobody is called hi',
            commColor: 'var(--ansi-bright-green, #44ff70)'
        };
        const details = getChatMessageDetails(tellMsg);
        expect(details?.color).toBe('var(--ansi-bright-green, #44ff70)');

        const sayMsg: any = {
            id: 'm2',
            type: 'comm',
            isComm: true,
            replyCommand: 'say',
            commSender: 'Elrond',
            commText: 'Welcome'
        };
        const sayDetails = getChatMessageDetails(sayMsg);
        expect(sayDetails?.color).toBe('#78BDE8');
    });
});
