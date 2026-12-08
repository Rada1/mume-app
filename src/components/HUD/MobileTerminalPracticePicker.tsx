/** @file MobileTerminalPracticePicker.tsx — Pure retro terminal 2-column Practice Picker matching MobileTerminalShopPicker. */
import React, { useEffect, useMemo, useState } from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';

const KNOWLEDGE_WORDS: Record<string, number> = {
    untrained: 0, awful: 10, bad: 20, poor: 35, average: 50,
    fair: 55, good: 70, 'very good': 82, superb: 92, master: 100,
};

const getKnowledgeMeta = (knowledge: string) => {
    const trimmed = knowledge.trim();
    const pctMatch = trimmed.match(/(\d+)\s*%/);
    const pct = pctMatch
        ? Math.min(100, Math.max(0, Number(pctMatch[1])))
        : (KNOWLEDGE_WORDS[trimmed.toLowerCase()] ?? 0);
    const tier = pct >= 85 ? 'hi' : pct >= 60 ? 'mid' : pct > 0 ? 'low' : 'none';
    const label = pctMatch ? (pct === 0 ? '0%' : `${pct}%`) : (trimmed || '—');
    return { label, tier };
};

interface MobileTerminalPracticePickerProps {
    controller: ReturnType<typeof useCommandTreeController>;
    onClose: () => void;
}

// --- Pure Retro Terminal Practice Picker ---
export const MobileTerminalPracticePicker: React.FC<MobileTerminalPracticePickerProps> = ({
    controller,
    onClose,
}) => {
    const { practice } = controller;
    const [activeClass, setActiveClass] = useState('All');
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (!practice.open) practice.browse();
    }, [practice]);

    const resolvedClass = activeClass === 'All' || practice.groups.some(g => g.label === activeClass)
        ? activeClass
        : 'All';

    const query = search.trim().toLowerCase();
    const visibleSkills = useMemo(() => {
        const groups = resolvedClass === 'All'
            ? practice.groups
            : practice.groups.filter(g => g.label === resolvedClass);
        const flat = groups.flatMap(g => g.skills);
        return query ? flat.filter(s => s.name.toLowerCase().includes(query)) : flat;
    }, [practice.groups, query, resolvedClass]);

    const selected = practice.selected || visibleSkills[0] || null;
    useEffect(() => {
        if (!practice.selected && visibleSkills.length > 0) {
            practice.selectSkill(visibleSkills[0]);
        }
    }, [practice, visibleSkills]);

    const canTrain = Boolean(
        practice.guild.hasGuildmaster
        && practice.guild.available
        && selected
        && practice.training?.enabled
        && !practice.report.pendingCommand,
    );

    const statusText = !practice.guild.hasGuildmaster
        ? 'Known skills'
        : practice.guild.available
            ? `${practice.guild.sessionsLeft} session${practice.guild.sessionsLeft === 1 ? '' : 's'} left`
            : 'Loading guild…';

    const selectedMeta = selected
        ? [selected.skillClass || 'Other', selected.difficulty, selected.sessions, selected.mana ? `${selected.mana} mana` : null]
            .filter(Boolean)
            .join(' · ')
        : '';

    const trainTag = canTrain
        ? '1 sess'
        : !practice.guild.hasGuildmaster
            ? 'guild'
            : practice.training
                ? 'max'
                : 'n/a';

    return (
        <section
            className="command-tree-branch terminal-inline-popover mobile-terminal-picker mobile-terminal-practice-picker"
            aria-label="Practice skills and spells"
        >
            <header className="mobile-terminal-picker-header">
                <div className="mobile-terminal-picker-title-wrap">
                    <strong style={{ color: '#eab308' }}>Practice</strong>
                    <span className="mobile-terminal-picker-status">{statusText}</span>
                </div>
                <div className="mobile-terminal-shop-hdr-tools">
                    <button
                        type="button"
                        className="mobile-terminal-reset-btn"
                        disabled={Boolean(practice.report.pendingCommand)}
                        onClick={() => practice.browse()}
                    >
                        refresh
                    </button>
                    <button type="button" className="mobile-terminal-back-btn" onClick={onClose}>
                        ← back
                    </button>
                </div>
            </header>

            {practice.groups.length > 1 && (
                <div className="mobile-terminal-group-tabs" role="tablist" aria-label="Skill classes">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={resolvedClass === 'All'}
                        className={`mobile-terminal-group-tab${resolvedClass === 'All' ? ' is-active' : ''}`}
                        onClick={() => setActiveClass('All')}
                    >
                        All
                    </button>
                    {practice.groups.map(group => (
                        <button
                            key={group.label}
                            type="button"
                            role="tab"
                            aria-selected={resolvedClass === group.label}
                            className={`mobile-terminal-group-tab${resolvedClass === group.label ? ' is-active' : ''}`}
                            onClick={() => setActiveClass(group.label)}
                        >
                            {group.label}
                        </button>
                    ))}
                </div>
            )}

            <div className="mobile-terminal-picker-cols mobile-terminal-practice-cols">
                <div className="mobile-terminal-col mobile-terminal-col-actions">
                    <div className="mobile-terminal-col-hdr">Selected</div>
                    <div className="mobile-terminal-practice-detail">
                        {selected ? (
                            <>
                                <div className="mobile-terminal-practice-info">
                                    <div className="mobile-terminal-practice-name">{selected.name}</div>
                                    {selectedMeta && <div className="mobile-terminal-practice-meta">{selectedMeta}</div>}
                                    {practice.training?.skill.advice && (
                                        <div className="mobile-terminal-practice-advice">{practice.training.skill.advice}</div>
                                    )}
                                </div>
                                <div className="mobile-terminal-practice-actions">
                                    <button
                                        type="button"
                                        className="mobile-terminal-practice-btn is-primary"
                                        disabled={!canTrain}
                                        onClick={() => {
                                            controller.game.triggerHaptic(18);
                                            practice.train();
                                        }}
                                    >
                                        <span>Practice</span>
                                        <small>{trainTag}</small>
                                    </button>
                                    <button
                                        type="button"
                                        className="mobile-terminal-practice-btn"
                                        onClick={() => {
                                            controller.game.triggerHaptic(12);
                                            controller.executeHelp(selected.name);
                                        }}
                                    >
                                        <span>Help</span>
                                        <small>info</small>
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="mobile-terminal-empty">Select a skill to practice or inspect.</div>
                        )}
                    </div>
                </div>

                <div className="mobile-terminal-col mobile-terminal-col-targets">
                    <div className="mobile-terminal-col-hdr mobile-terminal-shop-right-hdr">
                        <span>Skills</span>
                        <input
                            type="search"
                            className="mobile-terminal-shop-search"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="> filter…"
                            aria-label="Filter skills"
                        />
                    </div>
                    <div className="mobile-terminal-col-body">
                        {visibleSkills.length > 0 ? visibleSkills.map(skill => {
                            const isSel = selected?.name === skill.name;
                            const meta = getKnowledgeMeta(skill.knowledge || '');
                            return (
                                <button
                                    key={skill.name}
                                    type="button"
                                    className={`mobile-terminal-row${isSel ? ' is-selected' : ''}`}
                                    aria-current={isSel ? 'true' : undefined}
                                    onClick={() => {
                                        controller.game.triggerHaptic(10);
                                        practice.selectSkill(skill);
                                    }}
                                >
                                    <span className="mobile-terminal-shop-name">
                                        {isSel ? `› ${skill.name}` : skill.name}
                                    </span>
                                    <span className="mobile-terminal-shop-meta">
                                        {skill.sessions && <span className="mobile-terminal-shop-qty">{skill.sessions}</span>}
                                        <span className={`mobile-terminal-know-${meta.tier}`}>{meta.label}</span>
                                    </span>
                                </button>
                            );
                        }) : (
                            <div className="mobile-terminal-empty">
                                {!practice.guild.hasGuildmaster
                                    ? 'No known skills returned.'
                                    : query ? 'No matching skills.' : 'Waiting for guildmaster listing…'}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
};
