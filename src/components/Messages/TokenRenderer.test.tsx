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
