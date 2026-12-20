/** @file useRosterActivity.test.ts - Physical actions stay separate from speech and combat. */
import { expect, it, vi } from 'vitest';
import { projectRoster } from './useLingeringRoster';
import { routeRosterActivity } from './useRosterActivity';
import type { Message } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

vi.mock('../context/GameContext', () => ({}));
// --- Logic Section: Same-actor bursts ---
const sam: CommandActionTargetEntry = { id: 's', label: 'Sam', group: 'players', scope: 'room', keyword: 'sam', context: 'sam', category: 'cat-ally' };
const room = { characters: [sam], objects: [] };
const line = (textRaw: string, timestamp = 100): Message => ({ textRaw, timestamp, type: 'game', html: '', id: textRaw });

it('stacks simultaneous item actions, speech and hits, expiring each independently', () => {
    const lines = [line('Sam picks up a ring.'), { ...line('Sam says hi.'), isComm: true, commSender: 'Sam' },
        { ...line('Sam bites you.', 800), isDamageImpact: true }, line('Sam removes a cloak.', 900)];
    expect(routeRosterActivity(lines, room, 900).rows.get('s')).toEqual(lines);
    expect(routeRosterActivity(lines, room, 2700).rows.get('s')).toEqual(lines.slice(1));
    expect(routeRosterActivity(lines, room, 3500).rows.get('s')).toEqual([lines[1]]);
    expect(routeRosterActivity(lines, room, 16000).log).toEqual([]);
});
it('keeps ambiguous names, major encounters and environmental events in the central log', () => {
    const lines = [line('Sam picks up a ring.'), line('You hear a noise.'), {...line('Sam is dead!'),isCombat:true}];
    expect(routeRosterActivity(lines, { characters: [sam, {...sam,id:'2'}], objects: [] }, 200).log).toEqual(lines);
    expect(routeRosterActivity(lines, room, 20000).log).toEqual([lines[1]]);
});
it('puts personal actions on the right and leaves urgent messages in the log', () => {
    const lines = [line('You remove a ring.'), line("You can't carry that."),
        { ...line('You grin.'), isSocial: true }, line('You say hello.'),
        { ...line('You hit Sam.'), isCombat: true }, { ...line('You fail to flee.'), isUrgent: true }];
    expect(routeRosterActivity(lines, room, 200).personal).toEqual(lines.slice(0, 5));
    expect(routeRosterActivity(lines, room, 200).log).toEqual(lines.slice(5));
    expect(routeRosterActivity(lines, room, 8000).personal).toEqual([lines[1]]);
});
it('keeps different attackers separate and never attributes a hit to its victim', () => {
    const wolf = {...sam, id:'wolf', label:'A wolf'};
    const lines = [{...line('A wolf bites you.'), isCombat:true}, {...line('Sam hits a wolf.'), isCombat:true}];
    const result = routeRosterActivity(lines, {characters:[sam,wolf], objects:[]}, 400);
    expect(result.rows.get('wolf')).toEqual([lines[0]]);
    expect(result.rows.get('s')).toEqual([lines[1]]);
});
it('shows avoided damage beside the opponent who made the attack', () => {
    const avoided = { ...line('Sam tries to hit you, but you parry.'), isAvoidDamageImpact: true, isCombat: true };
    const hit = { ...line('Sam hits you.'), isDamageImpact: true };
    const result = routeRosterActivity([avoided, hit], room, 200);
    expect(result.rows.get('s')).toEqual([avoided, hit]);
    expect(result.personal).toEqual([]);
});
it('attributes the shock response to You as a hit', () => {
    const result = routeRosterActivity([line('Your victim is shocked by your hit!')], room, 200);
    expect(result.personal[0]).toMatchObject({isCombat:true, combatSide:'player', isHitImpact:true});
    expect(result.log).toEqual([]);
});
it('keeps final events on the departing character and restores a returning character immediately', () => {
    const rows = projectRoster([{character:sam}], [], 200);
    const lines = ['Sam is incapacitated!', 'Sam dies.', 'Sam leaves west.'].map(text => ({...line(text),isUrgent:true}));
    const cache = new Map<string,string>();
    const result = routeRosterActivity(lines, {characters:rows.map(r=>r.character),objects:[]}, 300, cache);
    expect(result.rows.get('s')).toEqual(lines);
    expect(result.log).toEqual([]);
    expect(projectRoster(rows, [], 2000)).toEqual(rows);
    expect(projectRoster(rows, [sam], 2100)).toEqual([{character:sam}]);
    expect(projectRoster(rows, [], 2400)).toEqual([]);
    expect(routeRosterActivity(lines, {characters:[],objects:[]}, 3000, cache).log).toEqual([]);
});
