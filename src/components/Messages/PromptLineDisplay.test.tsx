// @vitest-environment jsdom
/**
 * @file PromptLineDisplay.test.tsx
 * @description Verifies clicking player prompt vitals briefly reveals numeric scores for 2s before reverting.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import { PromptLineDisplay } from './PromptLineDisplay';
import { useSettingsStore } from '../../stores/useSettingsStore';

const mockGetActiveVitals = vi.fn();

vi.mock('../../stores/useActiveGameState', () => ({
    getActiveVitals: () => mockGetActiveVitals(),
    useActiveCharacter: () => 'Ellessar',
    useActiveVitals: () => ({ ob: 92, db: 23, pb: 61, armour: 0 }),
}));

vi.mock('./TokenRenderer', () => ({
    TokenRenderer: ({ tokens }: { tokens?: Array<{ content: string }> }) => (
        <>{tokens?.map(t => t.content).join('')}</>
    )
}));

describe('PromptLineDisplay', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        useSettingsStore.setState({ isRetroMode: false, isObsidianMode: false });
        mockGetActiveVitals.mockReturnValue({
            hp: 214,
            maxHp: 214,
            mana: 98,
            maxMana: 120,
            move: 155,
            maxMove: 155
        });
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('frames a compact spectated prompt even when no vitals were sent', () => {
        const { container } = render(<PromptLineDisplay compact frameFallback text=">" />);
        expect(container.querySelector('.compact-prompt-roster .compact-prompt-frame')).toBeTruthy();
        expect(container.querySelector('.compact-prompt-spectate-text')?.textContent).toBe('>');
    });

    it('keeps the same Retro Buffer and Opponent slots as prompt targets come and go', () => {
        const { isRetroMode, isObsidianMode, theme, isClassicMode } = useSettingsStore.getState();
        useSettingsStore.setState({ isRetroMode: true, isObsidianMode: true, theme: 'dark', isClassicMode: false });
        try {
            const { container, rerender } = render(<PromptLineDisplay compact frameFallback text=">" />);
            const opponent = container.querySelector('.compact-prompt-opponent');
            const buffer = container.querySelector('.compact-prompt-buffer');
            expect(opponent?.classList.contains('is-empty-slot')).toBe(true);
            expect(buffer?.classList.contains('is-empty-slot')).toBe(true);

            rerender(<PromptLineDisplay compact text="*W HP:Fine an albino fish:Bad a guard:Hurt>" />);
            expect(container.querySelector('.compact-prompt-opponent')).toBe(opponent);
            expect(container.querySelector('.compact-prompt-buffer')).toBe(buffer);
            expect(opponent?.textContent).toContain('an albino fish');
            expect(container.querySelector('.compact-prompt-combat-ratings')).toBeNull();
            expect(within(opponent as HTMLElement).queryByTitle('Opponent mana unknown')).toBeNull();
            expect(within(opponent as HTMLElement).queryByTitle('Opponent movement unknown')).toBeNull();
            expect(buffer?.textContent).toContain('a guard');
            const names = [...container.querySelectorAll('.compact-prompt-name')].map(name => name.textContent);
            expect(names).toEqual(['an albino fish', 'a guard']);
            expect(within(opponent as HTMLElement).getByText('HP:')).toBeTruthy();
            expect(within(buffer as HTMLElement).getByText('HP:')).toBeTruthy();

            rerender(<PromptLineDisplay compact text="*W HP:Fine>" />);
            expect(opponent?.classList.contains('is-empty-slot')).toBe(true);
            expect(buffer?.classList.contains('is-empty-slot')).toBe(true);
        } finally {
            cleanup();
            useSettingsStore.setState({ isRetroMode, isObsidianMode, theme, isClassicMode });
        }
    });

    it('shows an XP and TP prompt and adds observed vitals only when provided', () => {
        const text = 'o[ CW XP:272k TP:0>';
        const { rerender } = render(<PromptLineDisplay compact frameFallback text={text} />);
        expect(screen.getByText(text)).toBeTruthy();
        expect(screen.queryByText('Healthy')).toBeNull();

        rerender(<PromptLineDisplay compact frameFallback text={text}
            observedStatuses={{ health: 'Wounded' }} promptVitalPercentages={{ health: 50 }} />);
        expect(screen.getByText('Wounded')).toBeTruthy();
        expect(screen.getByText('XP:272k TP:0')).toBeTruthy();
        expect(screen.getByText('(Spectate)')).toBeTruthy();
        expect(screen.queryByText('Full')).toBeNull();
    });

    it('briefly reveals numeric scores out of combat without bubbling pointer events', () => {
        const parentPointerUp = vi.fn();
        const parentClick = vi.fn();
        render(
            <div onPointerUp={parentPointerUp} onClick={parentClick}>
                <PromptLineDisplay
                    text="*W Mana:Warm>"
                    promptVitalPercentages={{ health: 100, mana: 82, move: 100 }}
                />
            </div>
        );

        expect(screen.getByText('Healthy')).toBeTruthy();
        expect(screen.getByText('Fresh')).toBeTruthy();
        expect(screen.getByText('Warm')).toBeTruthy();

        const hpEl = screen.getByText('Healthy');
        expect(fireEvent.pointerDown(hpEl)).toBe(false);
        fireEvent.pointerUp(hpEl);
        fireEvent.click(hpEl);

        expect(parentPointerUp).not.toHaveBeenCalled();
        expect(parentClick).not.toHaveBeenCalled();
        expect(screen.getByText('214/214')).toBeTruthy();
        expect(screen.getByText('155/155')).toBeTruthy();
        expect(screen.getByText('98/120')).toBeTruthy();

        act(() => {
            vi.advanceTimersByTime(2000);
        });

        expect(screen.getByText('Healthy')).toBeTruthy();
        expect(screen.getByText('Fresh')).toBeTruthy();
        expect(screen.getByText('Warm')).toBeTruthy();
    });

    it('does not reveal numeric scores during combat', () => {
        render(
            <PromptLineDisplay
                text="*W Mana:Warm a Morgundul orc-guard:Hurt>"
                promptVitalPercentages={{ health: 100, mana: 82, move: 100 }}
                inCombat
            />
        );

        fireEvent.click(screen.getByText('Healthy'));
        expect(screen.queryByText('214/214')).toBeNull();
        expect(screen.getByText('Healthy')).toBeTruthy();
    });

    it('lists the player, buffer, and opponent by name and uses the same HP format', () => {
        const { container, rerender } = render(<PromptLineDisplay compact text="*W HP:Healthy MN:Full MV:Fresh a Morgundul orc-guard:Fine Elletestmage:Wounded>"
            promptVitalPercentages={{ opponentHealth: 50 }} />);
        const prompt = container.querySelector('.compact-prompt-roster');
        expect(prompt?.querySelector('.compact-prompt-frame')?.getAttribute('aria-hidden')).toBe('true');
        const identities = [...(prompt?.querySelectorAll('.compact-prompt-name') ?? [])].map(name => name.textContent);
        expect(identities).toEqual(['a Morgundul orc-guard', 'Elletestmage', 'Ellessar']);
        const roles = [...(prompt?.querySelectorAll('.compact-prompt-owner') ?? [])];
        expect(roles.map(role => role.textContent)).toEqual(['(Opponent)', '(Buffer)', '(You)']);
        expect(roles.every(role => role.previousElementSibling?.classList.contains('compact-prompt-vitals'))).toBe(true);
        expect(screen.getAllByText('HP').map(label => label.className)).toEqual([
            'compact-prompt-vital-label',
            'compact-prompt-vital-label', 'compact-prompt-vital-label'
        ]);
        expect(container.querySelector('.prompt-chrome-symbol, .prompt-chrome-end, .is-low-vital')).toBeNull();
        expect(prompt?.querySelectorAll('.prompt-seg-bar')).toHaveLength(5);
        for (const label of ['Opponent mana unknown', 'Opponent movement unknown']) {
            expect(screen.getByTitle(label).textContent).toMatch(/^(MN|MV) —$/);
            expect(screen.getByTitle(label).querySelector('.prompt-seg-bar')).toBeNull();
        }
        expect(prompt?.querySelectorAll('[data-vital-kind="health"] .prompt-seg.is-filled')).toHaveLength(6);
        expect(prompt?.querySelectorAll('[data-vital-kind="opponentHealth"] .prompt-seg.is-filled')).toHaveLength(3);

        rerender(<PromptLineDisplay compact inCombat text="*W HP:Healthy MN:Full MV:Fresh a Morgundul orc-guard:Fine Elletestmage:Wounded>" />);
        expect(screen.getByText('(Fighting)')).toBe(roles[0]);
        expect(roles[0].parentElement?.querySelector('.compact-prompt-name')?.textContent).toBe('a Morgundul orc-guard');
        expect(roles[0].classList.contains('is-fighting')).toBe(true);
        expect(screen.getByText('(Buffer)')).toBe(roles[1]);
        rerender(<PromptLineDisplay compact text="*W HP:Healthy MN:Full MV:Fresh a Morgundul orc-guard:Fine Elletestmage:Wounded>" />);
        expect(screen.getByText('(Opponent)')).toBe(roles[0]);
        expect(roles[0].classList.contains('is-fighting')).toBe(false);

        rerender(<PromptLineDisplay compact text="![>" />);
        expect(container.querySelector('.compact-prompt-roster')).toBe(prompt);
        expect(screen.queryByText('(Opponent)')).toBeNull();
        expect(screen.queryByText('(Buffer)')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'HP Healthy' }));
        expect(screen.getByText('214/214')).toBeTruthy();
    });

    it('aligns mobile combat health and puts Fighting after the active opponent’s HP', () => {
        const { container, rerender } = render(<PromptLineDisplay alignCombatVitals
            text="*W HP:Fine MN:Full MV:Fresh an albino fish:Fine>"
            promptVitalPercentages={{ health: 66, opponentHealth: 83 }} />);
        const rows = container.querySelectorAll<HTMLElement>('.compact-prompt-aligned > .compact-prompt-group');
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByText('HP').parentElement?.textContent).toBe('HP Fine');
        expect(rows[0].textContent).toMatch(/^You HP Fine Mana Full Moves Fresh/);
        expect(within(rows[1]).getByText('Fighting').previousElementSibling?.textContent).toBe('HP Fine');
        expect(within(rows[1]).getByTitle('an albino fish')).toBeTruthy();
        expect(rows[0].querySelectorAll('[data-vital-kind="health"] .prompt-seg.is-filled')).toHaveLength(5);
        expect(rows[1].querySelectorAll('[data-vital-kind="opponentHealth"] .prompt-seg.is-filled')).toHaveLength(5);

        rerender(<PromptLineDisplay alignCombatVitals text="*W HP:Fine an albino fish:Bad a guard:Hurt>" />);
        expect(screen.getByText('Buffer').previousElementSibling?.textContent).toBe('HP Hurt');
        expect(screen.getByText('Fighting').previousElementSibling?.textContent).toBe('HP Bad');

        rerender(<PromptLineDisplay compact alignCombatVitals text="*W HP:Fine>" />);
        expect(container.querySelector('.compact-prompt-aligned')).toBeNull();
        expect(screen.queryByText('Fighting')).toBeNull();
    });
});
