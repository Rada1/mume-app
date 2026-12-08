/** @file logHintLines.ts — Recognizes tutorial hint lines shared by the log and controls. */
import type { Message } from '../types';
import { stripAnsiControlSequences } from './ansi';

// --- Server Hint Syntax ---

export const LOG_HINT_HEADER = /^#\s*Hint:\s*(.*)$/i;
export const LOG_HINT_CONTINUATION = /^#\s*(.*)$/;

export function getGameLogLine(message: Message): string | undefined {
    if (message.type !== 'game' || message.isComm || message.isRoomName || message.isSocial) return undefined;
    return (message.textOnly || stripAnsiControlSequences(message.textRaw)).trim();
}

export const splitLogHintInstruction = (line: string): RegExpMatchArray | null =>
    line.match(/^(Type\s+)(.+?)(\s+to\s+.+)$/i);
