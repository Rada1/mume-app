/** @file commandRecoveryLesson.ts — Teaches MUME syntax from observed command failures. */
import type { GmcpOccupant } from '../types';
import { getRoomTargetSuggestions } from '../objects/roomTargetSuggestions';
import { MUME_COMMANDS } from './mumeCommandCatalog';

// --- Recognition ---
const pickup = /^(?:pick\s+up|grab)\s+(?:the\s+)?(.+)$/i;
const misplacedPickup = /^you can't find any up on .+\.$/i;
const throwCharacter = /^throw\s+(?:the\s+)?(.+?)\s+(?:in|into|onto|at)\s+.+$/i;
const missingItem = /^you do not have any .+\.$/i;
const unknown = /^i do not understand that command\.(?: did you mean ([a-z]+)\?)?$/i;
const social = /^(?:have fun|play|joke|socialize)\s+with\s+(?:the\s+)?(.+)$/i;

export const isCommandRecoveryReply = (command: string, reply: string): boolean =>
    /^arglebargle, glop-glyf!\?!$/i.test(reply.trim()) || unknown.test(reply.trim())
    || (pickup.test(command) && misplacedPickup.test(reply.trim()))
    || (throwCharacter.test(command) && missingItem.test(reply.trim()));

// --- Lessons ---
export const getCommandRecoveryLesson = (
    command: string, reply: string, occupants: GmcpOccupant[], characterName: string
) => {
    const findCharacter = (name: string) => getRoomTargetSuggestions(occupants, [], 'characters', characterName)
        .filter(target => {
            const words = new Set(`${target.label} ${target.value}`.toLowerCase().match(/[\w'-]+/g));
            return name.toLowerCase().split(/\s+/).every(word => words.has(word));
        }).slice(0, 2);

    if (pickup.test(command) && misplacedPickup.test(reply.trim())) {
        return { explanation: 'The game read “up” as the item name. Use get <item> to pick up an object.', options: [] };
    }
    const thrown = throwCharacter.exec(command);
    if (thrown && missingItem.test(reply.trim())) {
        const targets = findCharacter(thrown[1]);
        return {
            explanation: targets.length
                ? 'Throw expects a carried item first. The client has no known action for throwing that character.'
                : 'Throw expects a carried item first.',
            options: targets.map(target => ({
                key: target.key, label: `Examine ${target.label}`, command: `examine ${target.value}`, hint: 'Inspect the character'
            }))
        };
    }
    const unknownMatch = unknown.exec(reply.trim());
    if (!unknownMatch) return null;

    const socialMatch = social.exec(command);
    const targets = socialMatch ? findCharacter(socialMatch[1]) : [];
    const suggestedVerb = unknownMatch[1]?.toLowerCase();
    const verbs = suggestedVerb === 'laugh' ? ['laugh', 'wave'] : ['wave', 'laugh'];
    const options = targets.flatMap(target => verbs.map(verb => ({
        key: `${verb}-${target.key}`, label: `${verb === 'wave' ? 'Wave' : 'Laugh'} at ${target.label}`,
        command: `${verb} at ${target.value}`, hint: 'Social'
    }))).slice(0, 3);
    if (!options.length && suggestedVerb && MUME_COMMANDS.some(entry => entry.full === suggestedVerb)) {
        options.push({
            key: 'server-command-help', label: `Help with ${suggestedVerb}`,
            command: `help ${suggestedVerb}`, hint: 'Server suggestion'
        });
    }
    return {
        explanation: targets.length
            ? 'Socials use a specific action. Try wave at <character> or laugh at <character>.'
            : 'The game did not recognize that command.',
        options
    };
};
