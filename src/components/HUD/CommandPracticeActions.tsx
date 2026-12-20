/** @file CommandPracticeActions.tsx — Skill details and guild training in the command column. */
import React from 'react';
import type { CommandPracticeActionsProps } from '../../types';
import { useCommandPracticeActions } from '../../hooks/useCommandPracticeActions';
import './CommandPractice.css';

// --- Render Section ---
export const CommandPracticeActions: React.FC<CommandPracticeActionsProps> = ({ practice, onRequestHelp, isHelpMode = false }) => {
    const actions = useCommandPracticeActions({ practice, onRequestHelp });
    if (!practice.selected) {
        return <footer className="command-practice-actions retro-practice-footer" aria-label="Skill and spell commands">
            <div className="retro-practice-hint">Select a skill to practice or inspect.</div>
        </footer>;
    }
    const meta = [
        practice.selected.skillClass || 'Other',
        practice.selected.difficulty,
        practice.selected.sessions,
        practice.selected.mana ? `${practice.selected.mana} mana` : null
    ].filter(Boolean).join(' · ');
    return <footer className="command-practice-actions retro-practice-footer" aria-label="Skill and spell commands">
        <div className="retro-practice-target">{practice.selected.name}{meta ? ` (${meta})` : ''}:</div>
        {practice.training?.skill.advice && <div className="retro-practice-advice">{practice.training.skill.advice}</div>}
        <div className="retro-practice-buttons">
            {actions.map(action => <button key={action.button.id} type="button" data-menu-item="true"
                className={`retro-practice-act${isHelpMode ? ' is-help-mode' : ''}`}
                data-practice-action={action.button.label.toLowerCase()}
                disabled={action.disabled} title={action.title} aria-label={action.button.label}
                onPointerDown={event => event.stopPropagation()}
                onClick={event => {
                    if (isHelpMode && practice.selected) { event.stopPropagation(); onRequestHelp(practice.selected.name); return; }
                    action.run();
                }}>
                {action.button.label}
            </button>)}
            <span className="retro-practice-note">{practice.training
                ? `${practice.guild.sessionsLeft} left`
                : practice.guild.hasGuildmaster ? 'Not offered here' : 'Visit guildmaster'}</span>
        </div>
    </footer>;
};
