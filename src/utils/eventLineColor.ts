/** @file eventLineColor.ts — Classifies game log lines into optional CC, healing, enter, and exit color buckets. */
import type { EntityToken, Token } from '../types';
import { ARRIVE_REGEX, LEAVE_REGEX } from './highlighterUtils';

export type EventLineColorKey = 'cc' | 'healing' | 'buffs' | 'door' | 'enter' | 'exit';
export type GroupmateCombatColorKey = 'groupmate-hit' | 'groupmate-damage';

// --- Logic Section ---
const ANSI_ESCAPE_RE = /\x1b\[[0-9;]*m/g;
const SPELL_CAST_ANNOUNCEMENT_RE = /^(?:\[\s*(?:cast|c|commune|pray)\b[^\]]*\]|.+\butters? the words\b)/i;
const DOOR_BASH_SHATTER_RE = /^you bash .+, shattering it completely!$/i;

const CC_PATTERNS: RegExp[] = [
    /\bsends? .+ sprawling\b/i,
    /\b(?:your bash at|bashes?|kicks?|stuns?|stunned|disarms?|disarmed|trips?|tripped|rescues?|rescued)\b/i,
    /\byour control on .+ is renewed\b/i,
    /\b(?:black breath|blinded|blindness|falls? asleep|silenced|cannot speak|flees? in terror|filled with fear|paralyzed|frozen in place|charmed|cursed|dispel magic|blocks? the .+ exit|breaks? the .+ door)\b/i,
];

const HEALING_PATTERNS: RegExp[] = [
    /^your scratches and bruises disappear\.?$/i,
    /\b(?:heals?|cured?|cures|bandages?|bandaged|restores?|refreshes?|removes? (?:the )?(?:poison|curse)|raises? .+ from the dead)\b/i,
    /\b(?:you feel (?:much )?better|a warm feeling fills your body|your wounds? (?:begin to )?(?:heal|close)|your vision returns)\b/i,
];

const BUFFS_PATTERNS: RegExp[] = [
    /^you start glowing\.?$/i,
    /^you stored it\.?$/i,
    /\ban energy begins to flow within your legs\b/i,
    /\bthe energy in your legs is refreshed\b/i,
    /\byou feel aware of all that is foul and evil\b/i,
    /\ba blue transparent wall slowly appears around\b/i,
    /\bthe light of aman shine upon\b/i,
    /\b(?:sanctuary|shroud|night vision|protection from evil|breath of briskness|detect magic|detect poison|enchant(?:ed|s)?)\b/i,
    /\b(?:feel(?:s)? (?:protected|righteous|stronger|brisk|more agile)|surrounded by a (?:white|shimmering) aura|eyes? (?:begin to )?glow|(?:starts?|begins?) to glow|blessed|armour spell|armor spell|magical shield)\b/i,
];

const DOOR_PATTERNS: RegExp[] = [
    /\*click\*\s+in a lock\b/i,
    /\bseems to blur for a while\b/i,
    /\b(?:door|gate|portcullis|hatch|trapdoor|grate|slab|staircase)\b.*\b(?:blurs?|shatters?)\b/i,
    /\bis filled with a bright light\b/i,
    /\bputs? all (?:your|his|her|its|their) weight against .+, trying to (?:open|close) it\b/i,
    /\b(?:is|was)\s+(?:opened|closed|locked|unlocked)\s+from the other side\b/i,
    /\b(?:opens?|closes?|locks?|unlocks?|picks?)\s+(?:the\s+)?(?:[\w-]+\s+){0,2}(?:door|gate|portcullis|hatch|trapdoor|grate|slab|curtain|entrance|exit)\b/i,
    /^the\s+(?:[\w-]+\s+){0,2}(?:door|gate|portcullis|hatch|trapdoor|grate)\s+(?:is|seems to be)\s+(?:open|closed|locked|unlocked)\b/i,
];

const ENTER_FALLBACK_RE = /^.+\s+(?:has arrived|arrives)\b/i;
const EXIT_FALLBACK_RE = /^.+\s+(?:has left|disappears|vanishes)\b/i;

export function classifyEventLineColor(rawText: string): EventLineColorKey | null {
    const text = rawText.replace(ANSI_ESCAPE_RE, '').trim();
    if (!text) return null;

    if (!SPELL_CAST_ANNOUNCEMENT_RE.test(text) && HEALING_PATTERNS.some(re => re.test(text))) return 'healing';
    if (DOOR_BASH_SHATTER_RE.test(text)) return 'door';
    if (CC_PATTERNS.some(re => re.test(text))) return 'cc';
    if (BUFFS_PATTERNS.some(re => re.test(text))) return 'buffs';
    if (DOOR_PATTERNS.some(re => re.test(text))) return 'door';
    if (ARRIVE_REGEX.test(text) || ENTER_FALLBACK_RE.test(text)) return 'enter';
    if (LEAVE_REGEX.test(text) || EXIT_FALLBACK_RE.test(text)) return 'exit';

    return null;
}

const normalizeMember = (raw: string): string =>
    raw.replace(/^[*-]+|[*-]+$/g, '').replace(/^(a|an|the)\s+/i, '').trim().toLowerCase();

const escapeRegExp = (value: string): string =>
    value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const matchesGroupmate = (groupMemberNames: Set<string>, candidate: string, fullPrefix?: string): boolean => {
    if (candidate && groupMemberNames.has(candidate)) return true;
    if (!fullPrefix) return false;
    return Array.from(groupMemberNames).some(member =>
        member.includes(' ') && (fullPrefix === member || fullPrefix.endsWith(` ${member}`)));
};

export function classifyGroupmateCombatLine(
    textRaw: string,
    tokens: Token[] | undefined,
    groupMemberNames: Set<string> | undefined,
): GroupmateCombatColorKey | null {
    if (!groupMemberNames || groupMemberNames.size === 0) return null;
    const text = textRaw.replace(ANSI_ESCAPE_RE, '').trim();
    if (!text) return null;

    if (tokens && tokens.length > 0) {
        const livingIndices: number[] = [];
        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            if (tok.type !== 'entity') continue;
            const category = (tok as EntityToken).metadata?.category;
            if (!category || /npc|enemy|neutral|ally|player/i.test(category)) {
                livingIndices.push(i);
            }
        }
        if (livingIndices.length > 0) {
            for (let pos = 0; pos < livingIndices.length; pos++) {
                const idx = livingIndices[pos];
                const candidate = normalizeMember(tokens[idx].content);
                const prefix = normalizeMember(tokens.slice(0, idx + 1).map(t => t.content).join(''));
                if (matchesGroupmate(groupMemberNames, candidate, prefix)) {
                    return pos === 0 ? 'groupmate-hit' : 'groupmate-damage';
                }
            }
        }
    }

    for (const member of groupMemberNames) {
        const escaped = escapeRegExp(member);
        if (new RegExp(`^(?:(?:a|an|the)\\s+)?[*-]*${escaped}[*-]*(?:\\s|'s\\b)`, 'i').test(text)) {
            return 'groupmate-hit';
        }
        if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
            return 'groupmate-damage';
        }
    }

    return null;
}
