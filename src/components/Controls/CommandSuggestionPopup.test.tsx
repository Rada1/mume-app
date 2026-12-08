/** @file CommandSuggestionPopup.test.tsx — Current target status is distinct from keyboard selection. */
// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CommandSuggestionPopup } from './CommandSuggestionPopup';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useDesktopCommandPaletteStore } from '../../stores/useDesktopCommandPaletteStore';
import { createButton } from '../../utils/buttonFactory';

// --- Target Presentation Checks ---
const initialRetroMode = useSettingsStore.getState().isRetroMode;
afterEach(() => {
    cleanup();
    useDesktopCommandPaletteStore.getState().setRail(null);
    useSettingsStore.setState({ isRetroMode: initialRetroMode });
});
it('shows target keywords and current-target status even when another option is selected', () => {
    render(<CommandSuggestionPopup show style={{}} showSpellPopup={false} showTargetPopup
        spellSuggestions={[]} commandSuggestions={[]} selectedTargetKey="other"
        targetSuggestions={[
            { key: 'guard', label: 'a Morgundul orc-guard', value: 'guard', meta: 'npc', category: 'cat-npc', isCurrentTarget: true },
            { key: 'other', label: 'a second guard', value: '2.guard', meta: 'npc' }
        ]}
        onChooseSpell={vi.fn()} onChooseTarget={vi.fn()} onToggleMagicKeyFavorite={vi.fn()}
        onClearMagicKey={vi.fn()} onChooseCommand={vi.fn()} />);
    const currentTarget = screen.getByRole('option', { name: /guard Current target/ });
    expect(currentTarget.getAttribute('aria-selected')).toBe('false');
    expect(currentTarget.getAttribute('data-target-kind')).toBe('enemy');
    const selectedTarget = screen.getByRole('option', { name: '2.guard' });
    expect(selectedTarget.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Current target')).toBeNull();
    expect(currentTarget.querySelector('.command-suggestion-current-target svg')).not.toBeNull();
    expect(currentTarget.querySelector('.command-suggestion-name')?.textContent).toBe('guard');
    expect(currentTarget.querySelector('.command-suggestion-keyword')).toBeNull();
    expect(currentTarget.querySelector('.command-suggestion-full')).toBeNull();
});

it('applies offensive command colors to both commands and aliases', () => {
    render(<CommandSuggestionPopup show style={{}} showSpellPopup={false} showTargetPopup={false}
        spellSuggestions={[]} targetSuggestions={[]} selectedCommandFull="bash"
        commandSuggestions={[
            { full: 'bash', display: 'bash', minimum: 'bas' },
            { full: 'slam', display: 'slam', minimum: 'slam', aliasExpansion: 'bash %n' }
        ]}
        onChooseSpell={vi.fn()} onChooseTarget={vi.fn()} onToggleMagicKeyFavorite={vi.fn()}
        onClearMagicKey={vi.fn()} onChooseCommand={vi.fn()} />);
    for (const name of ['bash', 'slam']) {
        const row = screen.getByText(name).closest('button')!;
        expect(row.style.getPropertyValue('--suggestion-command-color')).toBe('var(--ansi-bright-red, #f87171)');
    }
});

it('uses offensive and healing colors for spell suggestions', () => {
    useSettingsStore.setState({ isRetroMode: false });
    render(<CommandSuggestionPopup show style={{}} showSpellPopup showTargetPopup={false}
        commandSuggestions={[]} targetSuggestions={[]}
        spellSuggestions={[
            { key: 'fireball', label: 'Fireball', value: 'fireball', meta: 'spell' },
            { key: 'cure', label: 'Cure serious', value: 'cure serious', meta: 'spell' }
        ]}
        onChooseSpell={vi.fn()} onChooseTarget={vi.fn()} onToggleMagicKeyFavorite={vi.fn()}
        onClearMagicKey={vi.fn()} onChooseCommand={vi.fn()} />);
    expect(screen.getByText('Fireball').closest('button')!.style.getPropertyValue('--suggestion-command-color'))
        .toBe('var(--ansi-bright-red, #f87171)');
    expect(screen.getByText('Cure serious').closest('button')!.style.getPropertyValue('--suggestion-command-color'))
        .toBe('var(--ansi-bright-cyan, #38bdf8)');
});

it('shows quoted spell names and intent in Retro while choosing the original spell', () => {
    useSettingsStore.setState({ isRetroMode: true });
    const onChooseSpell = vi.fn();
    render(<CommandSuggestionPopup show style={{}} showSpellPopup showTargetPopup={false}
        commandSuggestions={[]} targetSuggestions={[]}
        spellSuggestions={[{ key: 'bless', label: 'Bless', value: 'bless', meta: 'spell' }]}
        onChooseSpell={onChooseSpell} onChooseTarget={vi.fn()} onToggleMagicKeyFavorite={vi.fn()}
        onClearMagicKey={vi.fn()} onChooseCommand={vi.fn()} />);
    const row = screen.getByRole('button', { name: /Cast\s*'Bless'/ });
    expect(row.querySelector('.command-suggestion-name')?.textContent).toBe("Cast 'Bless'");
    expect(row.querySelector('.command-suggestion-full')?.textContent).toBe('Buff');
    expect(row.querySelector('.retro-cast-prefix')?.textContent).toBe('Cast ');
    fireEvent.click(row);
    expect(onChooseSpell).toHaveBeenCalledWith('bless');
});

it('sends a target without choosing it first', () => {
    const choose = vi.fn();
    render(<CommandSuggestionPopup show style={{}} showSpellPopup={false} showTargetPopup
        spellSuggestions={[]} commandSuggestions={[]} targetSuggestions={[{ key: 'orc', label: 'orc', value: 'orc', meta: 'npc' }]}
        onChooseSpell={vi.fn()} onChooseTarget={choose} onToggleMagicKeyFavorite={vi.fn()} onClearMagicKey={vi.fn()} onChooseCommand={vi.fn()} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Send orc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send orc' }));
    expect(choose).toHaveBeenCalledTimes(1);
    expect(choose).toHaveBeenCalledWith('orc', true);
});

it('keeps the active category commands beside targets and highlights the selected spell', () => {
    const shroud = createButton({ id: 'shroud', label: 'Shroud', command: "cast 'shroud' %n", setId: 'skills' });
    const bless = createButton({ id: 'bless', label: 'Bless', command: "cast 'bless' %n", setId: 'skills' });
    const choose = vi.fn();
    const chooseTarget = vi.fn();
    useDesktopCommandPaletteStore.getState().setRail({ commands: [shroud, bless], choose });
    const view = render(<CommandSuggestionPopup show style={{}} showSpellPopup={false} showTargetPopup targetRail
        activeInput="cast 'shroud' " selectedCommandFull="cast" selectedTargetKey="self"
        spellSuggestions={[]} targetSuggestions={[{ key: 'self', label: 'Self', value: 'self', meta: 'self' }]}
        commandSuggestions={[]} onChooseSpell={vi.fn()} onChooseTarget={chooseTarget}
        onToggleMagicKeyFavorite={vi.fn()} onClearMagicKey={vi.fn()} onChooseCommand={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'shroud' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'bless' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('listbox', { name: 'MUME target suggestions' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'bless' }));
    expect(choose).toHaveBeenCalledWith(bless, expect.anything());
    fireEvent.click(screen.getByRole('option', { name: 'self' }));
    expect(chooseTarget).toHaveBeenCalledWith('self');
    expect(view.container.textContent).not.toContain("cast 'shroud'");
});

it('retains typed command alternatives when target selection begins', () => {
    const smile = { full: 'smile', display: 'sm(ile)', minimum: 'sm' };
    const smirk = { full: 'smirk', display: 'smir(k)', minimum: 'smir' };
    const choose = vi.fn();
    const props = { show: true, style: {}, targetRail: true, showSpellPopup: false,
        activeInput: 'smi', selectedCommandFull: 'smile', spellSuggestions: [],
        onChooseSpell: vi.fn(), onChooseTarget: vi.fn(), onToggleMagicKeyFavorite: vi.fn(),
        onClearMagicKey: vi.fn(), onChooseCommand: vi.fn(), onChooseRailCommand: choose };
    const view = render(<CommandSuggestionPopup {...props} showTargetPopup={false} commandSuggestions={[smile, smirk]} targetSuggestions={[]}/>);
    view.rerender(<CommandSuggestionPopup {...props} activeInput="smile " showTargetPopup commandSuggestions={[smile]}
        targetSuggestions={[{ key: 'self', label: 'Self', value: 'self', meta: 'self' }]}/>);
    expect(screen.getByRole('button', { name: 'smile' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'smirk' }));
    expect(choose).toHaveBeenCalledWith(smirk);
});
