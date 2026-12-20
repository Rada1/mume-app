// @vitest-environment jsdom
/** @file TokenRenderer.test.tsx — Covers switching between fallback HTML and parsed tokens. */
import React from 'react';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TokenRenderer } from './TokenRenderer';
import { useSettingsStore } from '../../stores/useSettingsStore';
const { groupNames } = vi.hoisted(() => ({ groupNames: new Set<string>() }));

vi.mock('../../context/GameContext', () => ({
    useTokenHighlight: () => ({
        target: 'orc',
        groupMemberNames: groupNames,
        inlineCategories: [],
        selectedObjectIds: new Set(),
    }),
}));

it('uses destination terrain color for an exit even when the server supplies a text color', () => {
    const view = render(<TokenRenderer exitTerrainColors={{ n: '#336699' }} tokens={[
        { type: 'entity', entityId: 'room-exit:n', content: 'north', metadata: { kind: 'exit', category: 'cat-exit', context: 'n', style: { color: '#ffffff' } } }
    ]} />);
    const exit = view.container.querySelector<HTMLElement>('[data-category="cat-exit"]');
    expect(exit?.style.getPropertyValue('--glow-color')).toBe('#336699');
    expect(exit?.style.getPropertyValue('--exit-custom-color')).toBe('#336699');
    view.unmount();
});

it('renders the selected action words with the emphasis class', () => {
    const view = render(<TokenRenderer highlightLogEmphasis tokens={[{ type: 'text', content: 'You drink the water.' }]} />);
    expect([...view.container.querySelectorAll('.log-emphasis-word')].map(element => element.textContent)).toEqual(['drink', 'water']);
    view.unmount();
});

it('renders track details separately from subdued explanatory text', () => {
    const view = render(<TokenRenderer highlightLogEmphasis tokens={[{ type: 'text', content: '- a faint track of a striped snake leading east done less than 7 hours ago' }]} />);
    expect([...view.container.querySelectorAll('.log-emphasis-word')].map(element => element.textContent)).toEqual(['striped snake', 'leading', 'east', '7 hours']);
    expect([...view.container.querySelectorAll('.track-prose')].map(element => element.textContent)).toEqual(['- a faint track of a ', ' ', ' ', ' done less than ', ' ago']);
    view.unmount();
});

it('uses the enemy color for a starred track subject only', () => {
    const previous = useSettingsStore.getState().enemyColor;
    useSettingsStore.setState({ enemyColor: '#cc2233', theme: 'dark' });
    const view = render(<TokenRenderer highlightLogEmphasis tokens={[{ type: 'text', content: '- a vague track of *a Man* leading west done less than 6 hours ago' }]} />);
    const enemy = view.container.querySelector<HTMLElement>('.track-enemy-word');
    expect(enemy?.textContent).toBe('*a Man*');
    expect(enemy?.style.getPropertyValue('--track-enemy-color')).toBe('#cc2233');
    expect(view.container.querySelectorAll('.track-enemy-word')).toHaveLength(1);
    view.unmount();
    useSettingsStore.setState({ enemyColor: previous });
});

it('colors road, trail and door markers separately without splitting the exit button', () => {
    const tokens = ['-north-', '=east=', '(south)', '[west]', '~up~'].map((content, index) => ({ type: 'entity' as const,
        entityId: `room-exit:${index}`, content, metadata: { kind: 'exit', category: 'cat-exit', context: index ? 'e' : 'n' } }));
    const view = render(<TokenRenderer tokens={tokens} exitTerrainColors={{ n: '#336699', e: '#55aa55' }} exitMarkerColors={{ '-': '#aa8844', '=': '#ccaa66', '(': '#f97316', '[': '#f97316', '~': '#0089ff' }} />);
    const buttons = view.container.querySelectorAll<HTMLElement>('[data-category="cat-exit"]');
    expect(buttons).toHaveLength(5);
    expect(buttons[0].textContent).toBe('-north-');
    expect(buttons[0].style.getPropertyValue('--glow-color')).toBe('#336699');
    expect([...buttons[0].querySelectorAll<HTMLElement>('.exit-route-marker')].map(marker => marker.style.getPropertyValue('--exit-marker-color'))).toEqual(['#aa8844', '#aa8844']);
    expect([...buttons[1].querySelectorAll<HTMLElement>('.exit-route-marker')].map(marker => marker.style.getPropertyValue('--exit-marker-color'))).toEqual(['#ccaa66', '#ccaa66']);
    expect(buttons[2].textContent).toBe('(south)');
    expect(buttons[3].textContent).toBe('[west]');
    expect([...buttons[2].querySelectorAll<HTMLElement>('.exit-route-marker')].map(marker => marker.style.getPropertyValue('--exit-marker-color'))).toEqual(['#f97316', '#f97316']);
    expect([...buttons[3].querySelectorAll<HTMLElement>('.exit-route-marker')].map(marker => marker.style.getPropertyValue('--exit-marker-color'))).toEqual(['#f97316', '#f97316']);
    expect(buttons[4].textContent).toBe('~up~');
    expect([...buttons[4].querySelectorAll<HTMLElement>('.exit-route-marker')].map(marker => marker.style.getPropertyValue('--exit-marker-color'))).toEqual(['#0089ff', '#0089ff']);
    view.rerender(<TokenRenderer tokens={tokens} />);
    expect(view.container.querySelectorAll('.exit-route-marker')).toHaveLength(0);
    view.unmount();
});

it('marks the full groupmate name without marking another creature sharing its keyword', () => {
    groupNames.add('brown wolf');
    const view = render(<TokenRenderer tokens={[
        { type:'entity', entityId:'demon', content:'a demon wolf', metadata:{ category:'cat-npc', context:'wolf' } },
        { type:'text', content:' and a brown ' },
        { type:'entity', entityId:'brown', content:'wolf', metadata:{ category:'cat-npc', context:'wolf' } },
    ]} />);
    const buttons = view.container.querySelectorAll('.inline-btn');
    expect(buttons[0].classList.contains('is-groupmate')).toBe(false);
    expect(buttons[1].classList.contains('is-groupmate')).toBe(true);
    view.unmount(); groupNames.clear();
});

// --- Hook order regression ---
it('updates the same renderer as parsed tokens arrive and are cleared', () => {
    const view = render(<TokenRenderer fallbackHtml="Waiting for tokens" />);
    try {
        expect(view.container.textContent).toBe('Waiting for tokens');

        view.rerender(<TokenRenderer tokens={[{ type: 'text', content: 'An orc arrives.' }]} />);
        expect(view.container.textContent).toBe('An orc arrives.');
        expect(view.container.querySelector('.target-highlighter')?.textContent).toBe('orc');

        view.rerender(<TokenRenderer tokens={[]} fallbackHtml="Waiting again" />);
        expect(view.container.textContent).toBe('Waiting again');
    } finally {
        view.unmount();
    }
});

it('uses the current NPC button color for parsed and legacy NPCs', () => {
    const original = useSettingsStore.getState();
    useSettingsStore.setState({ npcColor: '#d16ee7', theme: 'dark', isClassicMode: false });
    const view = render(<TokenRenderer tokens={[
        { type: 'entity', entityId: 'shopkeeper', content: 'a shopkeeper', metadata: { category: 'cat-npc', color: '#ffffff' } },
        { type: 'entity', entityId: 'guard', content: 'a guard', metadata: { category: 'npc' } },
        { type: 'entity', entityId: 'cat', content: 'a cat', metadata: { kind: 'npc', isNpc: true } },
    ]} />);
    try {
        const buttons = [...view.container.querySelectorAll<HTMLElement>('.inline-btn')];
        expect(buttons.map(button => button.style.getPropertyValue('--glow-color'))).toEqual(['#d16ee7', '#d16ee7', '#d16ee7']);
        useSettingsStore.setState({ npcColor: '#44aabb' });
        view.rerender(<TokenRenderer tokens={[
            { type: 'entity', entityId: 'shopkeeper', content: 'a shopkeeper', metadata: { category: 'cat-npc', color: '#ffffff' } },
        ]} />);
        expect(view.container.querySelector<HTMLElement>('.inline-btn')?.style.getPropertyValue('--glow-color')).toBe('#44aabb');
    } finally {
        view.unmount();
        useSettingsStore.setState(original);
    }
});
it('uses the chosen Ally color for local and remote player names', () => {
    const original = useSettingsStore.getState();
    useSettingsStore.setState({ playerColor: '#6cb4de', theme: 'dark', isClassicMode: false });
    const tokens = [
        { type: 'entity' as const, entityId: 'fundin', content: 'Fundin', metadata: { category: 'cat-ally' } },
        { type: 'entity' as const, entityId: 'lumidor', content: 'Lumidor', metadata: { category: 'cat-ally-remote' } },
    ];
    const view = render(<TokenRenderer tokens={tokens} />);
    try {
        const colors = () => [...view.container.querySelectorAll<HTMLElement>('.inline-btn')]
            .map(button => button.style.getPropertyValue('--glow-color'));
        expect(colors()).toEqual(['#6cb4de', '#6cb4de']);
        useSettingsStore.setState({ playerColor: '#cc88ee' });
        view.rerender(<TokenRenderer tokens={tokens} preferSettingsEntityColor />);
        expect(colors()).toEqual(['#cc88ee', '#cc88ee']);
    } finally {
        view.unmount();
        useSettingsStore.setState(original);
    }
});


it('uses the object color for legacy object tokens without a category', () => {
    const original = useSettingsStore.getState();
    useSettingsStore.setState({ objectColor: '#aabbcc', theme: 'dark', isClassicMode: false });
    const view = render(<TokenRenderer tokens={[{ type: 'entity', entityId: 'sword', content: 'a sword', metadata: { kind: 'object' } }]} />);
    try {
        expect(view.container.querySelector<HTMLElement>('.inline-btn')?.style.getPropertyValue('--glow-color')).toBe('#aabbcc');
    } finally { view.unmount(); useSettingsStore.setState(original); }
});


it('highlights only fighting in a room occupant line', () => {
    const view = render(<TokenRenderer isRoomContentsLine tokens={[
        { type: 'ansi', content: 'A ', style: { color: 'red' } },
        { type: 'entity', entityId: 'orc', content: 'orc', metadata: { category: 'cat-npc' } },
        { type: 'ansi', content: ' is here fighting YOU.', style: { color: 'red' } },
    ]} />);
    try {
        expect(view.container.textContent).toBe('A orc is here fighting YOU.');
        expect(view.container.querySelector('.room-fighting-indicator')?.textContent).toBe('fighting');
        expect([...view.container.querySelectorAll<HTMLElement>('.log-text-word:not(.room-fighting-indicator)')].every(node => node.style.color !== 'red')).toBe(true);
        expect(view.container.querySelector('.inline-btn')?.textContent).toBe('orc');
    } finally { view.unmount(); }
});
