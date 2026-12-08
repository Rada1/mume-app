/** @file useMumeTwoScene.test.ts — Covers combat attribution and activity fallback in the room view. */
import { describe, expect, it, vi } from 'vitest';
import type { Message } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { projectSceneOutput, sceneActorContinuation } from './useMumeTwoScene';
import { getSceneListChanges } from './useMumeTwoRoomChanges';

vi.mock('../context/GameContext', () => ({}));

// --- Scene fixtures ---
const orc: CommandActionTargetEntry = {
    id: 'orc', label: 'An orc', keyword: 'orc', context: 'orc', category: 'cat-enemy',
    group: 'npcs', scope: 'room',
};
const hit: Message = {
    id: 'hit', timestamp: 10000, type: 'combat', isCombat: true, html: '',
    textRaw: 'You hit an orc.',
    tokens: [
        { type: 'text', content: 'You hit ' },
        { type: 'entity', entityId: 'orc', content: 'an orc' },
        { type: 'text', content: '.' },
    ],
};

// --- Output routing ---
describe('MUME 2.0 recent output', () => {
    it('continues actor-led prose without repeating the room label', () => {
        expect(sceneActorContinuation("Gandalf says 'Follow me.'", 'Gandalf')).toBe("says 'Follow me.'");
        expect(sceneActorContinuation('An old man smiles at you.', 'old man')).toBe('smiles at you.');
        expect(sceneActorContinuation('You hit Gandalf.', 'Gandalf')).toBeUndefined();
        expect(sceneActorContinuation('Gandalfried smiles.', 'Gandalf')).toBeUndefined();
    });
    it('shows an unambiguous combat line beside the character and lets it expire there', () => {
        const current = projectSceneOutput([hit], [orc], 11000);
        expect(current.actions.get(orc.id)?.text).toBe(hit.textRaw);
        expect(current.activity).toEqual([]);
        const expired = projectSceneOutput([hit], [orc], 14000);
        expect(expired.actions.size).toBe(0);
        expect(expired.activity).toEqual([]);
    });

    it('keeps duplicate names and events predating an arrival out of character rows', () => {
        const ambiguous = projectSceneOutput([hit], [
            { ...orc, label: 'An orc (1)' }, { ...orc, id: 'orc-2', label: 'An orc (2)' },
        ], 11000);
        expect(ambiguous.actions.size).toBe(0);
        expect(ambiguous.activity[0]?.id).toBe(hit.id);

        const arrival: Message = { ...hit, id: 'room', type: 'room-name', isRoomArrival: true };
        expect(projectSceneOutput([hit, arrival], [orc], 11000).actions.size).toBe(0);
    });

    it('keeps a recent urgent line visible through a burst of routine output', () => {
        const urgent: Message = { ...hit, id: 'flee', type: 'game', textOnly: 'You failed to flee.', isUrgent: true };
        const burst = Array.from({ length: 9 }, (_, index) => ({ ...hit, id: `hit-${index}` }));
        const output = projectSceneOutput([urgent, ...burst], [], 11000);
        expect(output.activity).toHaveLength(2);
        expect(output.activity).toContainEqual(expect.objectContaining({ id: 'flee', urgent: true }));
    });

    it('places weather and speech in their own surfaces and omits generated roster counts', () => {
        const message = (id: string, type: Message['type'], textOnly: string): Message =>
            ({ id, type, textOnly, textRaw: textOnly, html: '', timestamp: 10000 });
        const output = projectSceneOutput([
            message('weather', 'weather', 'Rain sweeps across the road.'),
            message('counts', 'game', '[NPC: 1][Object: 5]'),
            { ...message('say', 'comm', 'An orc says, "Wait here."'), commSender: 'An orc', commAction: 'says' },
            { ...message('tell', 'comm', 'Ciltor tells you, "Come north."'), commAction: 'tells you' },
        ], [orc], 11000);
        expect(output.weather).toBe('Rain sweeps across the road.');
        expect(output.speech.get(orc.id)?.text).toBe('An orc says, "Wait here."');
        expect(output.remoteSpeech?.text).toBe('Ciltor tells you, "Come north."');
        expect(output.activity).toEqual([]);
    });

    it('routes plain local speech and parsed social actions, then removes both without resurfacing them', () => {
        const speech: Message = { ...hit, id: 'say', type: 'game', isCombat: false, tokens: undefined,
            textRaw: "An orc says 'Where are you?'" };
        const social: Message = { ...speech, id: 'bow', isSocial: true, textRaw: 'An orc bows deeply.' };
        const output = projectSceneOutput([speech, social], [orc], 11000);
        expect(output.speech.get(orc.id)?.text).toBe(speech.textRaw);
        expect(output.actions.get(orc.id)?.text).toBe(social.textRaw);
        expect(output.nextExpiry).toBe(13200);
        const expired = projectSceneOutput([speech, social], [orc], 19001);
        expect(expired.speech.size + expired.actions.size + expired.activity.length).toBe(0);
        expect(projectSceneOutput([{ ...speech, commRoomKey: '#1' }], [orc], 11000, '#2').speech.size).toBe(0);
    });

    it('tracks room entries, exits, and object stack changes by identity', () => {
        const lamp: CommandActionTargetEntry = { ...orc, id: 'lamp', label: 'lamp', group: 'objects', count: 2 };
        const newcomer = { ...orc, id: 'ally' };
        expect(getSceneListChanges([orc, lamp], [newcomer, { ...lamp, count: 1 }])).toEqual({
            added: [newcomer],
            removed: [orc, lamp],
        });
    });

    it('groups tutorial lines and fades a knock without moving either into activity', () => {
        const message = (id: string, textRaw: string): Message =>
            ({ id, type: 'game', textRaw, html: '', timestamp: 10000 });
        const knock = message('knock', 'You hear a knock from the other side of the door to the north.');
        const messages = [knock, message('header', '# Hint:'), message('hint', '# Type open exit to open the door.')];
        const fresh = projectSceneOutput(messages, [], 11000);
        expect(fresh.roomCue?.text).toBe(knock.textRaw);
        expect(fresh.hint?.lines).toEqual(['Type open exit to open the door.']);
        expect(fresh.activity).toEqual([]);
        expect(fresh.nextExpiry).toBe(17000);
        const afterKnock = projectSceneOutput(messages, [], 17001);
        expect(afterKnock.roomCue).toBeUndefined();
        expect(afterKnock.hint).toBeDefined();
        expect(afterKnock.activity).toEqual([]);
        expect(projectSceneOutput(messages, [], 40001).hint).toBeUndefined();
        const arrival: Message = { ...message('arrival', 'New room'), type: 'room-name', isRoomArrival: true };
        expect(projectSceneOutput([...messages, arrival], [], 11000)).toMatchObject({
            roomCue: undefined, hint: undefined, activity: [],
        });
    });

    it('anchors a descriptive arrival, tagged NPC speech, and a gesture under the short name', () => {
        const oldMan = { ...orc, id: 'old-man', label: 'old man' };
        const message = (id: string, textRaw: string): Message =>
            ({ id, type: 'game', textRaw, html: '', timestamp: 10000 });
        const output = projectSceneOutput([
            { ...message('arrive', '<movein>An old man with a pointy hat has arrived from the north.</movein>'),
                movementEvent: 'in', isUrgent: true },
            { ...message('say', '<say><character>An old man</character> says &apos;I am a friend.&apos;</say>'),
                type: 'comm', commSender: '&lt;character&gt;An old man&lt;/character&gt;', commAction: 'says' },
            message('smile', 'An old man smiles, examining you closely.'),
        ], [oldMan], 11000);
        expect(output.arrivalDirections.get(oldMan.id)).toBe('the north');
        expect(output.speech.get(oldMan.id)?.text).toBe("An old man says 'I am a friend.'");
        expect(output.actions.get(oldMan.id)?.text).toBe('An old man smiles, examining you closely.');
        expect(output.activity).toEqual([]);
    });

    it('keeps an item handoff beside its giver while nearby gestures change', () => {
        const gandalf = { ...orc, id: 'gandalf', label: 'Gandalf' };
        const message = (id: string, textRaw: string, timestamp: number): Message =>
            ({ id, type: 'game', textRaw, html: '', timestamp });
        const retrieve = message('retrieve', 'Gandalf retrieves something from under his cloak.', 10000);
        const give = message('give', 'Gandalf gives you a longsword.', 10100);
        const glance = message('glance', 'Gandalf looks at you again, this time looking hopeful.', 10200);
        const output = projectSceneOutput([retrieve, give], [gandalf], 11000);
        expect(output.actions.get(gandalf.id)?.text).toBe(retrieve.textRaw);
        expect(output.handoffs.get(gandalf.id)?.text).toBe(give.textRaw);
        const afterGlance = projectSceneOutput([retrieve, give, glance], [gandalf], 13500);
        expect(afterGlance.handoffs.get(gandalf.id)?.text).toBe(give.textRaw);
        expect(afterGlance.activity).toEqual([]);
        const expired = projectSceneOutput([give], [gandalf], 19200);
        expect(expired.handoffs.size).toBe(0);
        expect(expired.activity).toEqual([]);
        expect(projectSceneOutput([give], [], 11000).activity[0]?.text).toBe(give.textRaw);
    });

    it('attaches varied room prose from a known actor and keeps several lines together', () => {
        const gandalf = { ...orc, id: 'gandalf', label: 'Gandalf the Grey' };
        const message = (id: string, textRaw: string, timestamp: number): Message =>
            ({ id, type: 'game', textRaw, html: '', timestamp });
        const output = projectSceneOutput([
            message('point', 'Gandalf points to the east.', 10000),
            message('draw', 'Gandalf masterfully draws a longsword.', 10100),
            message('pause', 'Gandalf suddenly pauses, listening carefully to the sounds of the wilderness.', 10200),
            message('standing', 'Gandalf the Grey is standing here.', 10300),
        ], [gandalf], 11000);

        expect(output.actorActivity.get(gandalf.id)?.map(line => line.text)).toEqual([
            'Gandalf points to the east.',
            'Gandalf masterfully draws a longsword.',
            'Gandalf suddenly pauses, listening carefully to the sounds of the wilderness.',
            'Gandalf the Grey is standing here.',
        ]);
        expect(output.activity).toEqual([]);
        expect(sceneActorContinuation('Gandalf points to the east.', gandalf.label)).toBe('points to the east.');
        expect(sceneActorContinuation('Gandalf the Grey is standing here.', gandalf.label)).toBe('is standing here.');
    });
});
