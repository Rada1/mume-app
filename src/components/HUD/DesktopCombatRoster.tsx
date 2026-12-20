/** @file DesktopCombatRoster.tsx — Compact opponent and group health below character status. */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useDesktopCombatRoster } from '../../hooks/useDesktopCombatRoster';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getInlineGlowColor } from '../../utils/inlineActionModel';
import type { DesktopCombatRosterRow } from '../../types';
import './DesktopCombatRoster.css';

// --- Render Section ---
function VitalMeter({
    name,
    vital,
    label,
    ariaKind,
    value,
    percent
}: {
    name: string;
    vital: 'health' | 'mana' | 'move';
    label: 'HP' | 'MN' | 'MV';
    ariaKind: 'health' | 'mana' | 'moves';
    value: string;
    percent: number | null;
}) {
    return <div className="desktop-combat-roster-vital" data-vital={vital}>
        <span className="desktop-combat-roster-vital-label">{label}</span>
        <span className="desktop-combat-roster-health">{value}</span>
        <span className="desktop-combat-roster-meter" role="img" aria-label={`${name} ${ariaKind}: ${value}`} data-known={percent !== null}>
            {percent !== null && <span style={{ width: `${percent}%` }} />}
        </span>
    </div>;
}

function HealthRow({ row, isBuffer, rowRef }: { row: DesktopCombatRosterRow; isBuffer?: boolean; rowRef?: React.Ref<HTMLDivElement> }) {
    const npcAttr = row.isNpc ? 'true' : undefined;
    if (row.kind === 'opponent') {
        return <div className="desktop-combat-roster-row" data-kind={row.kind} data-npc={npcAttr}>
            <div className="desktop-combat-roster-vitals">
                <span className="desktop-combat-roster-name">{row.name}</span>
                <span className="desktop-combat-roster-health">{row.health}</span>
                <span className="desktop-combat-roster-meter" role="img" aria-label={`${row.name} health: ${row.health}`} data-known={row.percent !== null}>
                    {row.percent !== null && <span style={{ width: `${row.percent}%` }} />}
                </span>
            </div>
        </div>;
    }

    return <div ref={rowRef} className="desktop-combat-roster-row" data-kind={row.kind} data-npc={npcAttr} data-buffer={isBuffer || undefined}>
        <div className="desktop-combat-roster-header">
            <span className="desktop-combat-roster-name">{row.name}</span>
            {row.details && row.details.length > 0 && <div className="desktop-combat-roster-details" aria-label={`${row.name} group details`}>
                {row.details.map(detail => <span key={detail.label} className="desktop-combat-roster-detail" title={`${detail.label}: ${detail.value}`}>
                    <span>{detail.label}:</span> {detail.value}
                </span>)}
            </div>}
        </div>
        <div className="desktop-combat-roster-bars">
            <VitalMeter name={row.name} vital="health" label="HP" ariaKind="health" value={row.health} percent={row.percent} />
            {row.mana && <VitalMeter name={row.name} vital="mana" label="MN" ariaKind="mana" value={row.mana.value} percent={row.mana.percent} />}
            {row.moves && <VitalMeter name={row.name} vital="move" label="MV" ariaKind="moves" value={row.moves.value} percent={row.moves.percent} />}
        </div>
    </div>;
}

export function DesktopCombatRoster({ characterName }: { characterName: string }) {
    const { rows, inCombat, buffer, bufferGroupId, selfHealth } = useDesktopCombatRoster(characterName);
    const categoryOverrides = useSettingsStore(state => state.categoryOverrides);
    const playerColor = useSettingsStore(state => state.playerColor);
    const enemyColor = useSettingsStore(state => state.enemyColor);
    const npcColor = useSettingsStore(state => state.npcColor);
    const theme = useSettingsStore(state => state.theme);
    const opponentRows = rows.filter(row => row.kind === 'opponent');
    const groupRows = rows.filter(row => row.kind === 'group');
    const opponentCardRef = useRef<HTMLElement | null>(null);
    const rosterSectionRef = useRef<HTMLElement | null>(null);
    const bufferRowRef = useRef<HTMLDivElement | null>(null);
    const [opponentTop, setOpponentTop] = useState(0);

    useLayoutEffect(() => {
        if (!bufferGroupId || !bufferRowRef.current || !opponentCardRef.current) {
            setOpponentTop(0);
            return;
        }
        const syncTop = () => {
            if (!bufferRowRef.current || !opponentCardRef.current) return;
            const parent = opponentCardRef.current.offsetParent as HTMLElement | null;
            if (!parent) {
                setOpponentTop(0);
                return;
            }
            const next = Math.max(0, Math.round(bufferRowRef.current.getBoundingClientRect().top - parent.getBoundingClientRect().top));
            setOpponentTop(next);
        };
        syncTop();
        const section = rosterSectionRef.current;
        if (!section) return;
        section.addEventListener('scroll', syncTop, { passive: true });
        return () => section.removeEventListener('scroll', syncTop);
    }, [bufferGroupId, groupRows.length, opponentRows.length]);

    if (!rows.length) return null;

    const groupmateColor = getInlineGlowColor(
        'cat-ally',
        categoryOverrides,
        { player: playerColor || undefined, ally: playerColor || undefined },
        theme
    ) || playerColor || undefined;
    const opponentColor = getInlineGlowColor(
        'cat-enemy',
        categoryOverrides,
        { enemy: enemyColor || undefined },
        theme
    ) || enemyColor || undefined;
    const npcNameColor = getInlineGlowColor(
        'cat-npc',
        categoryOverrides,
        { npc: npcColor || undefined },
        theme
    ) || npcColor || undefined;
    const rosterStyle = (groupmateColor || opponentColor || npcNameColor)
        ? ({
            ...(groupmateColor ? { '--groupmate-name-color': groupmateColor } : {}),
            ...(opponentColor ? { '--opponent-name-color': opponentColor } : {}),
            ...(npcNameColor ? { '--npc-name-color': npcNameColor } : {})
        } as React.CSSProperties)
        : undefined;

    return <div
        className="desktop-combat-roster-root"
        aria-label="Opponent and group health"
        data-combat-active={inCombat || undefined}
        style={rosterStyle}
    >
        {opponentRows.length > 0 && <aside ref={opponentCardRef} className="desktop-combat-opponent-card" aria-label="Current opponent" style={opponentTop > 0 ? { top: `${opponentTop}px` } : undefined}>
            {opponentRows.map(row => {
                const defender = buffer || selfHealth;
                const isBuffered = Boolean(buffer);
                return <div key={row.id} className="desktop-combat-opposed" data-buffered={isBuffered || undefined}>
                    <div className="desktop-combat-opposed-side is-opponent">
                        <div className="desktop-combat-opposed-head">
                            <span className="desktop-combat-opposed-name">{row.name}</span>
                            <span className="desktop-combat-opposed-val">{row.health}</span>
                        </div>
                        <span className="desktop-combat-roster-meter" role="img" aria-label={`${row.name} health: ${row.health}`} data-known={row.percent !== null}>
                            {row.percent !== null && <span style={{ width: `${row.percent}%` }} />}
                        </span>
                    </div>
                    <span className="desktop-combat-opposed-icon" aria-hidden="true" title={isBuffered ? `${defender.name} buffering` : 'Direct combat'}>
                        {isBuffered ? (
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                        ) : (
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>
                        )}
                    </span>
                </div>;
            })}
        </aside>}
        {groupRows.length > 0 && <section ref={rosterSectionRef} className="desktop-combat-roster" aria-label="Party health" data-has-buffer={Boolean(bufferGroupId) || undefined}>
            <div className="desktop-combat-roster-section-label">PARTY ({groupRows.length})</div>
            {groupRows.map(row => <HealthRow key={row.id} row={row} isBuffer={row.id === bufferGroupId} rowRef={row.id === bufferGroupId ? bufferRowRef : undefined} />)}
        </section>}
    </div>;
}
