/** @file trackMessageRanges.ts — Identify the creature, direction and age in a track report. */

// --- Logic Section ---
export function getTrackMessageRanges(text: string): { start: number; end: number }[] {
    const match = /^\s*-\s+[^\r\n]*?\btracks? of\s+(?:(?:a|an|the)\s+)?(.+?)\s+(?:(leading)\s+|(coming from)\s+(?:the\s+)?)(north(?:east|west)?|south(?:east|west)?|east|west|up|down)\s+done\s+(?:(?:less|more) than\s+|about\s+)?(\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?))\s+ago\b/i.exec(text);
    if (!match) return [];
    let searchFrom = match.index;
    return [match[1], match[2] || match[3], match[4], match[5]].map(value => {
        const start = text.indexOf(value, searchFrom);
        searchFrom = start + value.length;
        return { start, end: searchFrom };
    });
}
