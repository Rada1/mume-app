/** @file Tests inspection styling boundaries in the chronological transcript. */

import { describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { buildLogInspectionDisplay } from './logInspectionRows';

// --- Fixtures ---

function line(id: string, textRaw: string, type: Message['type'] = 'game'): Message {
    return { id, textRaw, type, html: textRaw, timestamp: 0 };
}

describe('buildLogInspectionDisplay', () => {
    it('keeps interior blanks within a pouch response and speech outside it', () => {
        const messages = [
            line('heading', 'In your sable pouch (worn on belt):', 'snoop'),
            line('ring', 'a golden topaz ring; it glows blue', 'snoop'),
            line('blank', '', 'snoop'),
            line('scrolls', 'three purple scrolls', 'snoop'),
            line('chat', 'Uffe says: Hello', 'comm'),
            line('room', 'In the Tower', 'room-name'),
        ];
        expect([...buildLogInspectionDisplay(messages).rows]).toEqual([
            ['heading', 'start'], ['ring', 'middle'], ['blank', 'blank'], ['scrolls', 'end'],
        ]);
    });

    it('keeps inventory, equipment and headerless stats in separate panels', () => {
        const messages = [
            line('inventory', 'You are carrying:'),
            line('empty', 'Nothing.'),
            line('equipment', 'You are using:'),
            line('belt', '<worn on belt> a sable pouch'),
            line('info', 'OB: 110%, DB: 41%, PB: 104%'),
            line('needed', 'Needed: 1,085,011 xp'),
            line('prompt', 'HP:Healthy>', 'prompt'),
            line('combat', 'A guard strikes you.', 'combat'),
        ];
        expect([...buildLogInspectionDisplay(messages).rows]).toEqual([
            ['inventory', 'start'], ['empty', 'end'],
            ['equipment', 'start'], ['belt', 'end'],
            ['info', 'start'], ['needed', 'end'],
        ]);
    });

    it('keeps formatted info replies plain after a status panel', () => {
        const messages = [
            line('info-command', '>info', 'user'),
            line('stats', 'OB: 110%, DB: 41%, PB: 104%', 'status-event'),
            line('needed', 'Needed: 1,085,011 xp', 'status-event'),
            line('filter', '>info %g', 'snoop-command'),
            line('gold', '631', 'snoop'),
            line('tell', 'Uffe says: Hello', 'comm'),
        ];
        expect([...buildLogInspectionDisplay(messages).rows]).toEqual([
            ['stats', 'start'], ['needed', 'end'],
        ]);
    });

    it('keeps equipment attached after a spacer and a server-wrapped suffix', () => {
        const messages = [
            line('equipment', 'You are using:'),
            line('body', '<worn on body> a shining breastplate'),
            { ...line('spacer', '', 'system'), isSpacer: true },
            line('arms', '<worn on arms> a shining pair of vambraces; it glows'),
            line('wrapped', 'blue'),
            line('hands', '<worn on hands> a pair of steel gauntlets'),
            line('speech', 'Goraak says: Hello', 'comm'),
        ];
        const display = buildLogInspectionDisplay(messages);
        expect([...display.rows]).toEqual([
            ['equipment', 'start'], ['body', 'middle'], ['spacer', 'blank'],
            ['arms', 'middle'], ['wrapped', 'blank'], ['hands', 'end'],
        ]);
        expect(display.visibleMessages.find(message => message.id === 'arms')?.textOnly)
            .toBe('<worn on arms> a shining pair of vambraces; it glows blue');
        expect(display.visibleMessages.some(message => message.id === 'wrapped')).toBe(false);
    });

    it('keeps definite articles and compound quantities in one panel sized to its longest line', () => {
        const longItem = 'twenty-four piles of white petals, ' + 'each tied with a strip of green silk '.repeat(3).trim();
        const messages = [
            line('heading', 'In your silvan satchel (worn on back):'),
            line('scalp', 'the scalp of Varmo'),
            line('leaves', 'a dozen piles of long, slender green leaves'),
            line('petals', longItem),
            line('speech', 'Uffe says: Hello', 'comm'),
        ];
        const display = buildLogInspectionDisplay(messages);
        expect([...display.rows]).toEqual([
            ['heading', 'start'], ['scalp', 'middle'], ['leaves', 'middle'], ['petals', 'end'],
        ]);
        expect(display.widths.get('heading')).toBe(longItem.length + 2);
        expect(display.widths.get('scalp')).toBe(display.widths.get('petals'));
    });

    it('surfaces character prose and the stat, practice and group tables in order', () => {
        const messages = [
            line('info', 'You are a male Ainu.'),
            line('age', 'You are 272 years, 3 months, and 19 days old.'),
            line('mood', 'Your mood is wimpy. You will flee if your hit points go below 109.'),
            line('speech', 'Uffe says: Hello', 'comm'),
            line('stat', '[stat]', 'status-event'),
            line('bonuses', 'OB: 92%, DB: 23%, PB: 61%, Armour: 0%. Wimpy: 109. Mood: wimpy.', 'status-event'),
            line('practice', 'Skill / Spell    Knowledge  Difficulty  Class       Mana  Casting time'),
            line('rule', '────────────────────────────────'),
            line('skill', 'Cure light    Poor      Easy       Cleric       10  Very short'),
            line('group', 'Group Member    Hits Mana   Moves State Room'),
            line('member', 'Dracol      495/522      102/166      A Dark Cell'),
            line('arrival', 'Uffe arrives from the east.', 'movement'),
        ];
        expect([...buildLogInspectionDisplay(messages).rows]).toEqual([
            ['info', 'start'], ['age', 'middle'], ['mood', 'end'],
            ['stat', 'start'], ['bonuses', 'end'],
            ['practice', 'start'], ['rule', 'middle'], ['skill', 'end'],
            ['group', 'start'], ['member', 'end'],
        ]);
    });

    it('recognizes headerless stat output and keeps its numbers with its prose', () => {
        const messages = [
            line('command', '>stat', 'snoop-command'),
            line('stats', 'OB: 96%, DB: 22%, PB: 95%, Armour: 84%. Wimpy: 100. Mood: wimpy.'),
            line('needed', 'Needed: 936,465 xp, 0 tp. Gold: 772. Alert: normal.'),
            line('affected', 'Affected by:'),
            line('blindness', '- blindness'),
            line('next', '>twid', 'snoop-command'),
        ];
        const display = buildLogInspectionDisplay(messages);
        expect([...display.rows]).toEqual([
            ['stats', 'start'], ['needed', 'middle'], ['affected', 'middle'], ['blindness', 'end'],
        ]);
        expect([...display.characterRows]).toEqual(['stats', 'needed', 'affected', 'blindness']);
    });

    it('groups ANSI-styled spectate output even when the generic log flags its header as combat', () => {
        const messages = [
            line('command', '>gr', 'snoop-command'),
            {
                ...line('heading', 'Group Member    \x1b[1mHits\x1b[0m Mana  Moves State Room', 'combat'),
                isCombat: true,
                isSnoop: true,
            },
            { ...line('rule', '──────────────────────────────', 'snoop'), isSnoop: true },
            { ...line('dracol', 'Dracol   \x1b[32m522/522\x1b[0m   40/166    High Moors', 'snoop'), isSnoop: true },
            { ...line('uffe', 'Uffe   496/496   71/167  ?  High Moors', 'snoop'), isSnoop: true },
            line('next', '>l', 'snoop-command'),
        ];
        expect([...buildLogInspectionDisplay(messages).rows]).toEqual([
            ['heading', 'start'], ['rule', 'middle'], ['dracol', 'middle'], ['uffe', 'end'],
        ]);
    });

    it('groups the where marker, table and players while leaving combat outside', () => {
        const messages = [
            line('marker', '[where]', 'where-list'),
            line('heading', 'Player           Distance    Direction  Room', 'where-list'),
            line('rule', '---------------------------------------------', 'where-list'),
            line('player', 'Vorlon           Very near              Midst of a Quarry', 'where-list'),
            line('combat', 'Vorlon pierces an orc slavemaster.', 'combat'),
        ];
        const display = buildLogInspectionDisplay(messages);
        expect([...display.rows]).toEqual([
            ['marker', 'start'], ['heading', 'middle'], ['rule', 'middle'], ['player', 'end'],
        ]);
        expect(display.gearRows.size).toBe(0);
    });

    it('preserves merged row identity when new messages are appended', () => {
        const messages = [
            line('equipment', 'You are using:'),
            line('arms', '<worn on arms> a shining pair of vambraces; it glows'),
            line('wrapped', 'blue'),
            line('speech', 'Goraak says: Hello', 'comm'),
        ];
        const first = buildLogInspectionDisplay(messages);
        const second = buildLogInspectionDisplay([...messages, line('next', 'You nod.', 'game')]);
        expect(second.visibleMessages.find(m => m.id === 'arms')).toBe(
            first.visibleMessages.find(m => m.id === 'arms')
        );
    });
});
