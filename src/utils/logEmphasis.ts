/** @file logEmphasis.ts — Identify game messages that should remain fully visible. */
import type { Message } from '../types';
import { matchSpellCompletion } from '../constants/spellCompletionMessages';
import { stripAnsiControlSequences } from './ansi';

// --- Logic Section ---
export const isFullOpacityNotice = (message: Message): boolean => {
    if (!['game', 'combat', 'snoop'].includes(message.type) || message.isComm || message.isSocial) return false;
    if (message.isMagicRipple) return true;
    const text = (message.textOnly || stripAnsiControlSequences(message.textRaw)).trim();
    if (/^.+\s+begins some strange incantations\.\.\.$/i.test(text)) return true;
    if (/^The .+ seems to blur for a while\.$/i.test(text)) return true;
    if (/^(?:You begin to move silently to the back of your victim|You start to concentrate|You carefully examine the ground around you, looking for tracks)\.\.\.$/i.test(text)) {
        return true;
    }
    return matchSpellCompletion(text) !== null;
};
