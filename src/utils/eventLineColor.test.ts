/** @file eventLineColor.test.ts — Tests for CC, healing, enter, and exit line classification. */
import { describe, expect, it } from 'vitest';
import { classifyEventLineColor, classifyGroupmateCombatLine } from './eventLineColor';

describe('classifyEventLineColor', () => {
    it('classifies CC lines including bash sprawling and control spells', () => {
        expect(classifyEventLineColor('Your bash at the Necromancer (g) sends him sprawling.')).toBe('cc');
        expect(classifyEventLineColor('You kick the orc hard.')).toBe('cc');
        expect(classifyEventLineColor('The orc is blinded!')).toBe('cc');
        expect(classifyEventLineColor('A guard falls asleep.')).toBe('cc');
        expect(classifyEventLineColor('You have been silenced.')).toBe('cc');
        expect(classifyEventLineColor('The goblin is filled with fear!')).toBe('cc');
        expect(classifyEventLineColor('The warrior disarms you!')).toBe('cc');
        expect(classifyEventLineColor('The Nazgul breathes a cloud of black breath.')).toBe('cc');
        expect(classifyEventLineColor('Your control on a mother eagle (AA) is renewed!')).toBe('cc');
    });

    it('classifies healing lines', () => {
        expect(classifyEventLineColor('Gandalf heals your wounds.')).toBe('healing');
        expect(classifyEventLineColor('A warm feeling fills your body.')).toBe('healing');
        expect(classifyEventLineColor('You feel much better.')).toBe('healing');
        expect(classifyEventLineColor('You bandage the elf.')).toBe('healing');
        expect(classifyEventLineColor('She cures your blindness.')).toBe('healing');
    });

    it('does not treat cure spell announcements or cast echoes as healing effects', () => {
        expect(classifyEventLineColor("[cast 'cure light' rhekt]")).toBeNull();
        expect(classifyEventLineColor("Rhekt utters the words 'cure light'")).toBeNull();
        expect(classifyEventLineColor("Mantra utters the words 'cure serious'")).toBeNull();
        expect(classifyEventLineColor('She cures your blindness.')).toBe('healing');
    });

    it('classifies disappearing scratches and bruises as healing', () => {
        expect(classifyEventLineColor('Your scratches and bruises disappear.')).toBe('healing');
    });
    it('classifies buffs lines', () => {
        expect(classifyEventLineColor('You start glowing.')).toBe('buffs');
        expect(classifyEventLineColor('You are surrounded by a white aura.')).toBe('buffs');
        expect(classifyEventLineColor('You feel righteous.')).toBe('buffs');
        expect(classifyEventLineColor('Your eyes begin to glow.')).toBe('buffs');
        expect(classifyEventLineColor('You gain night vision.')).toBe('buffs');
        expect(classifyEventLineColor('A breath of briskness washes over you.')).toBe('buffs');
        expect(classifyEventLineColor('You feel protected from evil.')).toBe('buffs');
        expect(classifyEventLineColor('Your blade starts to glow very brightly!')).toBe('buffs');
        expect(classifyEventLineColor('You stored it.')).toBe('buffs');
        expect(classifyEventLineColor('An energy begins to flow within your legs as your body becomes lighter.')).toBe('buffs');
        expect(classifyEventLineColor('The energy in your legs is refreshed.')).toBe('buffs');
        expect(classifyEventLineColor('You feel aware of all that is foul and evil.')).toBe('buffs');
        expect(classifyEventLineColor('A blue transparent wall slowly appears around you.')).toBe('buffs');
        expect(classifyEventLineColor('You begin to feel the light of Aman shine upon you.')).toBe('buffs');
    });

    it('classifies door lines', () => {
        expect(classifyEventLineColor('You bash the trapdoor, shattering it completely!')).toBe('door');
        expect(classifyEventLineColor('You hear a *click* in a lock.')).toBe('door');
        expect(classifyEventLineColor('The door to the north seems to blur for a while.')).toBe('door');
        expect(classifyEventLineColor('The woodendoor is filled with a bright light.')).toBe('door');
        expect(classifyEventLineColor('Wérino puts all his weight against the mound, trying to close it.')).toBe('door');
        expect(classifyEventLineColor('The door is opened from the other side.')).toBe('door');
        expect(classifyEventLineColor('The gate is closed from the other side.')).toBe('door');
        expect(classifyEventLineColor('You unlock the heavy door.')).toBe('door');
    });

    it('classifies enter lines', () => {
        expect(classifyEventLineColor('Orc arrives from the east.')).toBe('enter');
        expect(classifyEventLineColor('A guard has arrived from the north.')).toBe('enter');
        expect(classifyEventLineColor('Elrond enters from the west.')).toBe('enter');
    });

    it('classifies exit lines', () => {
        expect(classifyEventLineColor('Orc leaves west.')).toBe('exit');
        expect(classifyEventLineColor('A guard flees north.')).toBe('exit');
        expect(classifyEventLineColor('Elrond enters the gate.')).toBe('exit');
    });

    it('returns null for routine melee and ambient lines', () => {
        expect(classifyEventLineColor('A lithe orc G (BB) panics, and attempts to flee.')).toBeNull();
        expect(classifyEventLineColor("A lithe orc G (BB) panics, but can't stop fighting to flee.")).toBeNull();
        expect(classifyEventLineColor('B: 74%, DB: 59%, PB: 69%, Armour: 15%. Wimpy: 40. Mood: wimpy.')).toBeNull();
        expect(classifyEventLineColor('You slash the orc hard.')).toBeNull();
        expect(classifyEventLineColor('The wind whispers through the trees.')).toBeNull();
        expect(classifyEventLineColor('   ')).toBeNull();
    });
});

describe('classifyGroupmateCombatLine', () => {
    it('distinguishes groupmate hits from groupmate damage', () => {
        const members = new Set(['lithe orc']);
        expect(classifyGroupmateCombatLine("A lithe orc (BB) cleaves a cavebear's right foreleg very hard.", undefined, members)).toBe('groupmate-hit');
        expect(classifyGroupmateCombatLine("A cavebear claws a lithe orc's right leg hard.", undefined, members)).toBe('groupmate-damage');
        expect(classifyGroupmateCombatLine('A wolf bites a rabbit.', undefined, members)).toBeNull();
    });
});
