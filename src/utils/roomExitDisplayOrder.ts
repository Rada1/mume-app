/** @file roomExitDisplayOrder.ts — Display room exits between descriptions and contents. */
import type { Message } from '../types';

const flaggedMessageCache = new WeakMap<Message, Map<number, Message>>();

function withRoomOrderFlags(
    message: Message,
    exitAfterContents: boolean,
    startFlag: boolean,
    endFlag: boolean,
    afterExits: boolean
): Message {
    const mask = (exitAfterContents ? 1 : 0)
        | (startFlag ? 2 : 0)
        | (endFlag ? 4 : 0)
        | (afterExits ? 8 : 0);
    let cache = flaggedMessageCache.get(message);
    if (cache) {
        const existing = cache.get(mask);
        if (existing) return existing;
    } else {
        cache = new Map();
        flaggedMessageCache.set(message, cache);
    }
    const next: Message = exitAfterContents
        ? { ...message, isRoomExitAfterContents: true }
        : { ...message, isRoomContentsStart: startFlag, isRoomBlockEnd: endFlag, isRoomContentsAfterExits: afterExits };
    cache.set(mask, next);
    return next;
}

// --- Logic Section ---
export function orderRoomExitsBeforeContents(messages: Message[], exitsBeforeContents = true): Message[] {
    let output: Message[] | undefined;
    let index = 0;
    while (index < messages.length) {
        if (!messages[index].isRoomName) { index++; continue; }
        const start = index + 1;
        let end = start;
        while (end < messages.length && messages[end].isRoomBlock && !messages[end].isRoomName) end++;
        const block = messages.slice(start, end);
        const firstContent = block.findIndex(message => message.isRoomContentsLine && message.roomSection !== 'exits' && !message.isEmpty);
        const firstExit = block.findIndex(message => message.roomSection === 'exits' || message.type === 'room-exits');
        if (!exitsBeforeContents && firstContent >= 0 && firstExit > firstContent) {
            if (!output) output = messages.slice();
            output[start + firstExit] = withRoomOrderFlags(
                block[firstExit],
                true,
                Boolean(block[firstExit].isRoomContentsStart),
                Boolean(block[firstExit].isRoomBlockEnd),
                Boolean(block[firstExit].isRoomContentsAfterExits)
            );
        } else if (exitsBeforeContents && firstContent >= 0 && firstExit > firstContent) {
            const before = block.slice(0, firstContent);
            const contents = block.slice(firstContent).filter(message => message.roomSection !== 'exits' && message.type !== 'room-exits');
            const exits = block.slice(firstContent).filter(message => message.roomSection === 'exits' || message.type === 'room-exits');
            const originalFirst = block.find(message => message.isRoomContentsStart);
            const originalEnd = block.find(message => message.isRoomBlockEnd);
            const reordered = [...before, ...exits, ...contents].map((message, offset, rows) => {
                const startFlag = Boolean(originalFirst) && offset === before.length;
                const endFlag = Boolean(originalEnd) && offset === rows.length - 1;
                const afterExits = offset === before.length + exits.length;
                if (Boolean(message.isRoomContentsStart) === startFlag && Boolean(message.isRoomBlockEnd) === endFlag && Boolean(message.isRoomContentsAfterExits) === afterExits) return message;
                return withRoomOrderFlags(message, false, startFlag, endFlag, afterExits);
            });
            if (!output) output = messages.slice();
            output.splice(start, block.length, ...reordered);
        }
        index = Math.max(end, start);
    }
    return output || messages;
}
