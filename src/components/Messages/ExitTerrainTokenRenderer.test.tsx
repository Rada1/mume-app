// @vitest-environment jsdom
/** @file ExitTerrainTokenRenderer.test.tsx — Terrain colors for current regular and spectated logs. */
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExitTerrainTokenRenderer } from './ExitTerrainTokenRenderer';
import { useMessageStore } from '../../stores/useMessageStore';
import { useRoomStore } from '../../stores/useRoomStore';
import { useSpectateRoomStore } from '../../stores/spectate/useSpectateRoomStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { Message, Token } from '../../types';
import { Tokenizer } from '../../services/parser/Tokenizer';

vi.mock('../../context/GameContext', () => ({
    useGame: () => ({}),
    useTokenHighlight: () => ({ inlineCategories: [], selectedObjectIds: new Set(), groupMemberNames: new Set() })
}));
vi.mock('../../context/MapperContext', () => ({ useMapper: () => ({
    rooms: {}, serverIdIndexRef: { current: { '100': '10' } },
    preloadedCoordsRef: { current: { '10': [0, 0, 0, 'Field', { n: '11' }], '11': [0, 1, 0, 'Water'] } }
}) }));

// --- Logic Section ---
const tokens: Token[] = [{ type: 'entity', entityId: 'room-exit:n', content: 'north', metadata: {
    kind: 'exit', category: 'cat-exit', context: 'n', style: { color: '#ffffff' }
} }];
const message = (id: string, isRoomName = false): Message => ({ id, isRoomName, html: '', textRaw: '', type: 'game', timestamp: 1 });
afterEach(() => { cleanup(); useMessageStore.setState({ user: [], spectate: [] }); });

describe('exit terrain log rendering', () => {
    it.each(['user', 'spectate'] as const)('colors the current %s room even for an existing log line', view => {
        useSettingsStore.setState({ exitColorMatchesMap: true, mapTileset: 'classic', mapBrightness: 100 });
        useMessageStore.setState({ [view]: [message('heading', true), message('exit')] });
        (view === 'user' ? useRoomStore : useSpectateRoomStore).setState({ roomNum: 100 });
        const result = render(<ExitTerrainTokenRenderer messageId="exit" tokens={tokens} />);
        expect(result.container.querySelector<HTMLElement>('[data-category="cat-exit"]')?.style.getPropertyValue('--exit-custom-color')).toBe('#6eb2ed');
    });
    it('does not apply the current room to an older line without a recorded identity', () => {
        useSettingsStore.setState({ exitColorMatchesMap: true });
        useMessageStore.setState({ user: [message('old', true), message('exit'), message('new', true)] });
        useRoomStore.setState({ roomNum: 100 });
        const result = render(<ExitTerrainTokenRenderer messageId="exit" tokens={tokens} />);
        expect(result.container.querySelector<HTMLElement>('[data-category="cat-exit"]')?.style.getPropertyValue('--exit-custom-color')).toBe('');
    });
    it('colors door brackets split from directions by server ANSI formatting', () => {
        useSettingsStore.setState({ exitColorMatchesMap: true, mapTileset: 'retro', mapBrightness: 100 });
        useMessageStore.setState({ user: [message('heading', true), message('exit')] });
        useRoomStore.setState({ roomNum: 100 });
        const splitTokens = new Tokenizer().tokenize('<exits>Exits: [\x1b[31mdown\x1b[0m], (\x1b[32mnorth\x1b[0m), ~\x1b[34meast\x1b[0m~.</exits>', {});
        const result = render(<ExitTerrainTokenRenderer messageId="exit" tokens={splitTokens} />);
        const exits = result.container.querySelectorAll<HTMLElement>('[data-category="cat-exit"]');
        expect([...exits].map(exit => exit.textContent)).toEqual(['[down]', '(north)', '~east~']);
        const colors = [...result.container.querySelectorAll<HTMLElement>('.exit-route-marker')].map(marker => marker.style.getPropertyValue('--exit-marker-color'));
        expect(colors.slice(0, 4)).toEqual(['#f97316', '#f97316', '#f97316', '#f97316']);
        expect(colors[4]).toBe(colors[5]);
        expect(colors[4]).not.toBe('');
    });
});
