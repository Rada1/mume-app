/** @file CommandTargetRail.tsx — Compact command context and switching beside live target suggestions. */
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useDesktopCommandPaletteStore } from '../../stores/useDesktopCommandPaletteStore';
import type { MumeCommandEntry } from '../../utils/mumeCommandCatalog';
import type { SpellSuggestion } from '../../utils/spellSuggestionUtils';
import { getRetroCastSpell } from '../../utils/retroCommandLabels';

type RailOption = {
    key: string;
    label: string;
    command: string;
    selected: boolean;
    choose?: (event: React.MouseEvent<HTMLButtonElement>) => void;
};

const normalize = (command: string) => command.toLowerCase()
    .replace(/%n(?:\|[a-z]+)?|\$1|%p/gi, '').replace(/['"]/g, '').trim().replace(/\s+/g, ' ');
const spellName = (command: string) => command.trim().match(/^(?:cast|c|commune)\s+['"]([^'"]+)['"]/i)?.[1];

export const CommandTargetRail = ({ input, selectedCommand, commands, spells, onChooseCommand, onChooseSpell, commandColor }: {
    input: string;
    selectedCommand?: string | null;
    commands: MumeCommandEntry[];
    spells: SpellSuggestion[];
    onChooseCommand: (entry: MumeCommandEntry) => void;
    onChooseSpell: (spell: string) => void;
    commandColor: (command: string) => string | undefined;
}) => {
    const category = useDesktopCommandPaletteStore(state => state.rail);
    const activeSpell = spellName(input);
    const activeVerb = selectedCommand || input.trim().split(/\s+/)[0];
    const selectedKey = normalize(activeSpell ? `cast '${activeSpell}'` : activeVerb);
    const normalizedInput = normalize(input);
    const listRef = useRef<HTMLDivElement>(null);

    const options = useMemo<RailOption[]>(() => {
        const categoryCommands = category?.commands || [];
        const candidates = categoryCommands.map(button => ({
            button, key: normalize(button.command)
        }));
        const exact = candidates.find(entry => entry.key === selectedKey);
        const prefix = candidates.filter(entry => entry.key && normalizedInput.startsWith(entry.key + ' '))
            .sort((a, b) => b.key.length - a.key.length)[0];
        const chosenCategory = activeSpell ? exact : prefix && prefix.key.length > (exact?.key.length || 0) ? prefix : exact || prefix;
        if (category && chosenCategory) {
            return candidates.map(({ button, key }) => ({
                key: button.id,
                label: getRetroCastSpell(button.command) || button.label.replace(/%n/g, '').trim() || key,
                command: button.command,
                selected: button.id === chosenCategory.button.id,
                choose: event => category.choose(button, event)
            }));
        }
        if (activeSpell) {
            const known = spells.map(spell => ({
                key: spell.key, label: spell.label, command: `cast '${spell.value}'`,
                selected: spell.value.toLowerCase() === activeSpell.toLowerCase(),
                choose: () => onChooseSpell(spell.value)
            }));
            if (!known.some(option => option.selected)) known.unshift({
                key: activeSpell, label: activeSpell, command: `cast '${activeSpell}'`,
                selected: true, choose: () => onChooseSpell(activeSpell)
            });
            return known;
        }
        const typed: RailOption[] = commands.map(entry => ({
            key: entry.full, label: entry.full, command: entry.aliasExpansion || entry.full,
            selected: normalize(entry.full) === selectedKey,
            choose: () => onChooseCommand(entry)
        }));
        if (!typed.some(option => option.selected) && activeVerb) typed.unshift({
            key: activeVerb, label: activeVerb, command: activeVerb, selected: true
        });
        return typed;
    }, [activeSpell, activeVerb, category, commands, normalizedInput, onChooseCommand, onChooseSpell, selectedKey, spells]);

    useLayoutEffect(() => {
        const list = listRef.current;
        const selected = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!list || !selected) return;
        if (selected.offsetTop < list.scrollTop) list.scrollTop = selected.offsetTop;
        else if (selected.offsetTop + selected.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = selected.offsetTop + selected.offsetHeight - list.clientHeight;
        }
    }, [selectedKey, options.length]);

    return <section className="command-target-rail" aria-label="Commands">
        <div className="command-suggestion-heading">Commands</div>
        <div className="command-target-rail-list" ref={listRef}>
            {options.map(option => <button key={option.key} type="button"
                className={`command-suggestion-option is-command-row${option.selected ? ' is-selected' : ''}`}
                title={option.label} aria-pressed={option.selected}
                style={{ '--suggestion-command-color': commandColor(option.command) } as React.CSSProperties}
                onPointerDown={event => event.preventDefault()}
                onClick={event => { if (!option.selected) option.choose?.(event); }}>
                <span className="command-suggestion-name">{option.label}</span>
            </button>)}
        </div>
    </section>;
};
