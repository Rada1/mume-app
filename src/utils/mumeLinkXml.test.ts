// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import {
    createMumeLinkStreamState,
    normalizeMumeLinkLine,
    normalizeMumeLinkText,
    sanitizeMumeLinkHref,
    extractMumeHelpTopicFromUrl,
    convertMumeLinkTagsToHtml,
} from './mumeLinkXml';
import { Tokenizer } from '../services/parser/Tokenizer';
import { PipelineOrchestrator } from '../services/parser/PipelineOrchestrator';
import { parseHelpContent } from './helpUtils';

describe('mumeLinkXml', () => {
    it('normalizes wrapped <link> tags from MUME help output across lines', () => {
        const lines = [
            'Type         : <link href="https://mume.org/help/miscellaneous">Miscellaneous</link>',
            'This spell gives new <link href="https://mume.org/help/strength">strength</link> to your limbs and to those of your <link',
            'href="https://mume.org/help/friends">friends</link>, removing fatigue and exhaustion. If you\'re',
            'alone it will probably refresh you completely in a short time; in a large <link href="https://mume.org/help/group">group',
            '</link> the effect is diluted.',
            '',
            'You gain some <link href="https://mume.org/help/movement_points">movement</link><link',
            'href="https://mume.org/help/movement_points"> </link><link href="https://mume.org/help/movement_points">points</link>',
        ];

        const state = createMumeLinkStreamState();
        const normalized = lines.map(line => normalizeMumeLinkLine(line, state));

        expect(normalized).toEqual([
            'Type         : <link href="https://mume.org/help/miscellaneous">Miscellaneous</link>',
            'This spell gives new <link href="https://mume.org/help/strength">strength</link> to your limbs and to those of your ',
            '<link href="https://mume.org/help/friends">friends</link>, removing fatigue and exhaustion. If you\'re',
            'alone it will probably refresh you completely in a short time; in a large <link href="https://mume.org/help/group">group</link>',
            'the effect is diluted.',
            '',
            'You gain some <link href="https://mume.org/help/movement_points">movement</link>',
            '<link href="https://mume.org/help/movement_points">points</link>',
        ]);
    });

    it('merges adjacent same-href <link> tags on the same line', () => {
        const input = 'Gain <link href="https://mume.org/help/movement_points">movement</link><link href="https://mume.org/help/movement_points"> </link><link href="https://mume.org/help/movement_points">points</link>.';
        expect(normalizeMumeLinkText(input)).toBe(
            'Gain <link href="https://mume.org/help/movement_points">movement points</link>.'
        );
    });

    it('keeps multi-line link body clickable on both lines', () => {
        const input = [
            'See <link href="https://mume.org/help/movement_points">movement',
            'points</link> for details.',
        ].join('\n');

        expect(normalizeMumeLinkText(input)).toBe([
            'See <link href="https://mume.org/help/movement_points">movement</link>',
            '<link href="https://mume.org/help/movement_points">points</link> for details.',
        ].join('\n'));
    });

    it('sanitizes href protocols and extracts MUME help topics', () => {
        expect(sanitizeMumeLinkHref('https://mume.org/help/movement_points')).toBe('https://mume.org/help/movement_points');
        expect(sanitizeMumeLinkHref('javascript:alert(1)')).toBeNull();
        expect(sanitizeMumeLinkHref('data:text/html,hi')).toBeNull();

        expect(extractMumeHelpTopicFromUrl('https://mume.org/help/miscellaneous')).toBe('miscellaneous');
        expect(extractMumeHelpTopicFromUrl('https://mume.org/help/movement_points')).toBe('movement points');
        expect(extractMumeHelpTopicFromUrl('https://docs.mume.org/wiki/')).toBeNull();
    });

    it('tokenizes <link> tags into UrlToken without raw XML markup', () => {
        const line = 'Class        : <link href="https://mume.org/help/cleric">Cleric</link>';
        const tokens = Tokenizer.tokenize(line, {});
        expect(tokens).toEqual([
            { type: 'text', content: 'Class        : ' },
            { type: 'url', content: 'Cleric', href: 'https://mume.org/help/cleric' },
        ]);

        const msg = PipelineOrchestrator.processTextLine(line, '', 'game', {});
        expect(msg.textOnly).toBe('Class        : Cleric');
        expect(msg.html).toContain('<a class="mume-link"');
        expect(msg.html).toContain('href="https://mume.org/help/cleric"');
        expect(msg.html).toContain('data-help-topic="cleric"');
        expect(msg.html).not.toContain('&lt;link');
    });

    it('converts escaped <link> tags in help content without corrupting uppercase topic buttons', () => {
        const raw = [
            'BOB, BREATH OF BRISKNESS',
            'Type : <link href="https://mume.org/help/miscellaneous">Miscellaneous</link>',
            'See <link',
            'href="https://mume.org/help/friends">friends</link> for help.',
        ].join('\n');

        const parsed = parseHelpContent(raw);
        expect(parsed.contentHtml).toContain('class="mume-link"');
        expect(parsed.contentHtml).toContain('href="https://mume.org/help/miscellaneous"');
        expect(parsed.contentHtml).toContain('data-help-topic="friends"');
        expect(parsed.contentHtml).toContain('class="help-topic-btn"');
        expect(parsed.contentHtml).not.toContain('&lt;link');
    });

    it('strips unsafe javascript hrefs while keeping link text', () => {
        const html = convertMumeLinkTagsToHtml('&lt;link href=&quot;javascript:alert(1)&quot;&gt;Click&lt;/link&gt;');
        expect(html).toBe('Click');
    });
});
