/** @file CommandPracticeTargets.tsx — Known skills and guild training in the selection column. */
import React from 'react';
import { ChevronRight, GraduationCap } from 'lucide-react';
import type { CommandPracticeProps } from '../../types';
import { useSettingsStore } from '../../stores/useSettingsStore';
import './CommandPractice.css';

const KNOWLEDGE_WORDS: Record<string, number> = {
    untrained: 0, awful: 10, bad: 20, poor: 35, average: 50,
    fair: 55, good: 70, 'very good': 82, superb: 92, master: 100
};

const getRetroKnowledgeMeta = (knowledge: string) => {
    const trimmed = knowledge.trim();
    const pctMatch = trimmed.match(/(\d+)\s*%/);
    const pct = pctMatch ? Math.min(100, Math.max(0, Number(pctMatch[1])))
        : (KNOWLEDGE_WORDS[trimmed.toLowerCase()] ?? 0);
    const tier = pct >= 85 ? 'hi' : pct >= 60 ? 'mid' : pct > 0 ? 'low' : 'none';
    const label = pctMatch ? (pct === 0 ? '0%' : `${pct}%`) : (trimmed || '—');
    return { label, tier };
};

// --- Render Section ---
interface CommandPracticeTargetsProps {
    practice: CommandPracticeProps['practice'];
    embedded?: boolean;
}

export const CommandPracticeTargets: React.FC<CommandPracticeTargetsProps> = ({ practice, embedded = false }) => {
    const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
    const [activeClass, setActiveClass] = React.useState('All');
    const resolvedClass = activeClass === 'All' || practice.groups.some(g => g.label === activeClass) ? activeClass : 'All';
    if (isRetro && embedded) {
        const visibleGroups = resolvedClass === 'All' ? practice.groups : practice.groups.filter(g => g.label === resolvedClass);
        const flatSkills = visibleGroups.flatMap(g => g.skills);
        const hasSessions = flatSkills.some(s => Boolean(s.sessions));
        return <div className="command-action-target-group command-practice-targets" aria-label="Practice Skills and Spells">
            {practice.groups.length > 1 && <nav className="retro-practice-tabs" aria-label="Skill classes">
                <button type="button" className={resolvedClass === 'All' ? 'is-active' : ''} aria-pressed={resolvedClass === 'All'} onClick={() => setActiveClass('All')}>All</button>
                {practice.groups.map(group => <button key={group.label} type="button" className={resolvedClass === group.label ? 'is-active' : ''}
                    aria-pressed={resolvedClass === group.label} onClick={() => setActiveClass(group.label)}>{group.label}</button>)}
            </nav>}
            {flatSkills.length > 0 ? <>
                <div className="retro-practice-ledger-head" aria-hidden="true">
                    <span className="retro-skill-name">SKILL</span>
                    {hasSessions && <span className="retro-skill-sess">SESS</span>}
                    <span className="retro-skill-know">KNOWLEDGE</span>
                </div>
                <div className="command-tree-section-commands">
                    {flatSkills.map(skill => {
                        const meta = getRetroKnowledgeMeta(skill.knowledge || '');
                        return <button key={skill.name} type="button" className="command-action-target-option retro-practice-row"
                            aria-current={practice.selected?.name === skill.name ? 'true' : undefined}
                            onPointerDown={event => event.stopPropagation()}
                            onClick={event => { event.stopPropagation(); practice.selectSkill(skill); }}>
                            <span className="retro-skill-name">{skill.name}</span>
                            {hasSessions && <span className="retro-skill-sess">{skill.sessions || '—'}</span>}
                            <span className={`retro-skill-know is-${meta.tier}`}>{meta.label}</span>
                        </button>;
                    })}
                </div>
            </> : <p className="command-action-target-empty">{!practice.guild.hasGuildmaster ? 'No known skills returned.' : practice.guild.available
                ? 'No skills or spells offered by this guildmaster.' : 'Waiting for this guildmaster’s practice listing.'}</p>}
        </div>;
    }
    const contents = <>
        <div className="command-practice-tools">
            <span>{!practice.guild.hasGuildmaster ? 'Known skills and spells · Visit a guildmaster to train'
                : practice.guild.available ? `${practice.guild.sessionsLeft} practice sessions left` : 'Checking guild training…'}</span>
        </div>
        {practice.groups.map(group => {
            const skills = group.skills.map(skill => <button key={skill.name} type="button" className={`command-action-target-option${embedded ? ' command-tree-row' : ''}`}
                aria-current={practice.selected?.name === skill.name ? 'true' : undefined} onClick={() => practice.selectSkill(skill)}>
                <span>{skill.name}</span><small>{skill.sessions && `${skill.sessions} · `}{skill.knowledge}</small>
            </button>);
            const skillItems = embedded ? <div className="command-tree-section-commands">{skills}</div> : skills;
            return <section key={group.label}
                className="command-action-target-subgroup command-practice-expanded-group" aria-label={group.label}>
                <div className="command-practice-group-heading"><span>{group.label}</span><small>{group.skills.length}</small></div>
                {skillItems}
            </section>;
        })}
        {!practice.groups.length && <p className="command-action-target-empty">{!practice.guild.hasGuildmaster ? 'No known skills returned.' : practice.guild.available
            ? 'No skills or spells offered by this guildmaster.' : 'Waiting for this guildmaster’s practice listing.'}</p>}
    </>;
    if (embedded) return <div className="command-action-target-group command-practice-targets" aria-label="Practice Skills and Spells">
        {contents}
    </div>;
    return <details className="command-action-target-group command-practice-targets" open={practice.open}
        onMouseEnter={() => practice.setOpen(true)} onMouseLeave={() => practice.setOpen(false)}
        onToggle={event => practice.setOpen(event.currentTarget.open)} aria-label="Practice Skills and Spells">
        <summary><ChevronRight className="command-action-target-chevron" size={12} aria-hidden="true" />
            <GraduationCap size={12} aria-hidden="true" /><span>Practice Skills and Spells</span><small>{practice.skills.length}</small></summary>
        {contents}
    </details>;
};
