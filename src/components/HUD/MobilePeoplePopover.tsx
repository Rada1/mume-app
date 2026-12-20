/** @file MobilePeoplePopover.tsx - People lists with actions attached to each person. */
import React, { useEffect, useRef, useState } from 'react';
import type { CustomButton, DrawerLine, GameStats, GroupMember } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { getGroupMemberHits, getGroupMemberMana, getGroupMemberMoves, getGroupMemberName, getGroupMemberState } from '../../utils/groupMemberStatus';
import { LineItem } from '../Drawers/LineItem';
import { stripAnsiCodes } from '../../utils/ansi';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import './MobilePeoplePopover.css';

type View = 'group' | 'online';
type Props = {
    view: View;
    members: CommandActionTargetEntry[]; selfName: string; selfStats: GameStats; selfRoom: string;
    found: CommandActionTargetEntry[]; groupCommands: CustomButton[]; findCommands: CustomButton[];
    validTargets: (button: CustomButton) => CommandActionTargetEntry[];
    onAction: (button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onSelectMember?: () => void;
    whoLines: DrawerLine[];
    whereLines?: DrawerLine[];
    onPeopleTab?: (tab: 'online' | 'nearby') => void;
};

// --- People workspace ---
const displayRoom = (room: string | undefined) => stripAnsiCodes(room).replace(/\[(?:\d{1,3})(?:;\d{1,3})*m/g, '').trim();

const decodeHtmlEntities = (value: string) => value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const WHO_STATUS_TAG_RE = /\s*\((Newbie|Idle|Linkless|iM[wa]?|AFK)\)\s*$/i;

interface ParsedWhoPlayer {
    line: DrawerLine;
    prefix: string;
    isImmPrefix: boolean;
    name: string;
    title: string;
    tags: string[];
    isDim: boolean;
}

const parseWhoLines = (lines: DrawerLine[]) => {
    let onlineCount: string | null = null;
    let recentCount: string | null = null;
    const players: ParsedWhoPlayer[] = [];

    for (const line of lines) {
        const clean = decodeHtmlEntities(stripAnsiCodes(line.text)).replace(/\[(?:\d{1,3})(?:;\d{1,3})*m/g, '').trim();
        if (!clean || /^players$/i.test(clean) || /^-+$/.test(clean)) continue;
        const onMatch = clean.match(/^(\d+)\s+players?\s+on\.?$/i);
        if (onMatch) { onlineCount = onMatch[1]; continue; }
        const warMatch = clean.match(/(\d+)\s+recently\s+active/i);
        if (warMatch || /^\d+\s+accounts?\s+engaged/i.test(clean)) {
            if (warMatch) recentCount = warMatch[1];
            continue;
        }

        let rest = clean;
        let prefix = line.prefix ? decodeHtmlEntities(stripAnsiCodes(line.prefix)).replace(/\[(?:\d{1,3})(?:;\d{1,3})*m/g, '').trim() : '';
        let isImmPrefix = prefix.startsWith('*[');
        if (!prefix) {
            const prefixMatch = rest.match(/^(<[^>]+>|\*?\[[^\]]+\])\s+/);
            if (prefixMatch) {
                prefix = prefixMatch[1];
                isImmPrefix = prefix.startsWith('*[');
                rest = rest.slice(prefixMatch[0].length).trim();
            }
        }

        const tags: string[] = [];
        let tagMatch = rest.match(WHO_STATUS_TAG_RE);
        while (tagMatch) {
            tags.unshift(tagMatch[1]);
            rest = rest.slice(0, tagMatch.index).trim();
            tagMatch = rest.match(WHO_STATUS_TAG_RE);
        }

        const spaceIdx = rest.search(/\s/);
        const name = spaceIdx === -1 ? rest : rest.slice(0, spaceIdx);
        const title = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1).trim();
        if (!name) continue;

        const isDim = tags.some(t => /^(?:idle|linkless)$/i.test(t));
        players.push({ line, prefix, isImmPrefix, name, title, tags, isDim });
    }

    return { onlineCount, recentCount, players };
};
export const MobilePeoplePopover = ({ view, members, selfName, selfStats, selfRoom, found, groupCommands, findCommands, validTargets, onAction, onSelectMember, whoLines }: Props) => {
    const [selected, setSelected] = useState<CommandActionTargetEntry | null>(null);
    const [adding, setAdding] = useState(false);
    const panelRef = useRef<HTMLElement>(null);
    const selectTarget = (entry: CommandActionTargetEntry) => {
        setSelected(previous => previous?.id === entry.id ? null : entry);
    };
    useEffect(() => {
        if (!selected && !adding) return;
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Node && !panelRef.current?.contains(event.target)) { setSelected(null); setAdding(false); }
        };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [selected, adding]);
    const commands = view === 'group' ? groupCommands : findCommands;
    const addCommand = groupCommands.find(command => command.id === 'mobile-group-add' || /\badd\b/i.test(command.label));
    const addTargets = addCommand ? validTargets(addCommand) : [];
    const actions = selected ? commands.filter(command => view !== 'group' || validTargets(command).some(target =>
        target.id === selected.id || target.context.toLowerCase() === selected.context.toLowerCase())) : [];
    const rows = (entries: CommandActionTargetEntry[], empty: string) => entries.length ? entries.map(entry =>
        <button key={entry.id} type="button" className={`mobile-people-row${selected?.id === entry.id ? ' is-selected' : ''}`} onClick={event => selectTarget(entry)}>{entry.label}</button>
    ) : <p className="mobile-people-empty">{empty}</p>;
    const self: GroupMember | null = selfName ? { id:'self', name:selfName, type:'you', hp:selfStats.maxHp ? selfStats.hp : '',
        vits: { hp:selfStats.maxHp ? selfStats.hp : '', maxhp:selfStats.maxHp || '', mana:selfStats.maxMana ? selfStats.mana : '',
            maxmana:selfStats.maxMana || '', moves:selfStats.maxMove ? selfStats.move : '', maxmoves:selfStats.maxMove || '' }, room:selfRoom } : null;
    const groupEntries = self && !members.some(entry => entry.context.toLowerCase() === selfName.toLowerCase())
        ? [{ id:'people-self', label:selfName, context:selfName, keyword:selfName, category:'cat-ally', group:'group' as const, scope:'self' as const, groupMember:self }, ...members]
        : members;
    return <section ref={panelRef} className={`mobile-people-popover${view === 'group' ? ' is-group' : ''}`} aria-label="People">
        <div className="mobile-people-list">
            {view === 'group' ? groupEntries.length ? <div className="group-tui-list" role="list" aria-label="Group members">
                <div className="group-meta-bar">
                    <span>{groupEntries.length === 1 ? 'Solo' : `${groupEntries.length} in group`}</span>
                    <button type="button" className="group-add-link" aria-label="Add group member" aria-expanded={adding} onClick={() => { setSelected(null); setAdding(!adding); }}>+ Add</button>
                </div>
                {groupEntries.map(entry => {
                    const member = entry.groupMember;
                    const memberName = member ? getGroupMemberName(member) : entry.label;
                    const hits = member ? getGroupMemberHits(member) : '';
                    const mana = member ? getGroupMemberMana(member) : '';
                    const moves = member ? getGroupMemberMoves(member) : '';
                    const stateText = member ? getGroupMemberState(member) : '';
                    const roomText = displayRoom(member?.room);
                    const isSelf = member?.type === 'you';
                    const hpMatch = hits.match(/^(\d+)\/(\d+)/);
                    const isLowHp = Boolean(hpMatch && Number(hpMatch[2]) > 0 && Number(hpMatch[1]) / Number(hpMatch[2]) < 0.65);
                    return (
                        <div
                            key={entry.id}
                            role="listitem"
                            className={`group-tui-row${selected?.id === entry.id ? ' is-selected' : ''}`}
                            onClick={() => { onSelectMember?.(); setAdding(false); selectTarget(entry); }}
                        >
                            <div className="group-tui-top">
                                <div className="group-tui-identity">
                                    <button type="button" className={`group-tui-name${isSelf ? ' is-self' : ''}`} aria-pressed={selected?.id === entry.id}>
                                        {memberName}
                                    </button>
                                    {stateText && (
                                        <span className="group-tui-state" data-state={stateText.toLowerCase()}>
                                            {stateText}
                                        </span>
                                    )}
                                </div>
                                {roomText && <span className="group-tui-room">{roomText}</span>}
                            </div>
                            <div className="group-tui-vitals">
                                {hits && <span>HP <strong className={isLowHp ? 'is-low' : undefined}>{hits}</strong></span>}
                                {mana && <span>MN <strong>{mana}</strong></span>}
                                {moves && <span>MV <strong>{moves}</strong></span>}
                            </div>
                        </div>
                    );
                })}
            </div> : <p className="mobile-people-empty">No group members.</p> : whoLines.length ? (() => {
                const { onlineCount, recentCount, players } = parseWhoLines(whoLines);
                if (!players.length) {
                    return <div className="mobile-people-who">{whoLines.map(line => <div key={line.id} className="mobile-people-who-row"><LineItem line={line} /></div>)}</div>;
                }
                return <div className="mobile-people-who">
                    <div className="who-meta-bar">
                        <span>{onlineCount ?? players.length} online{recentCount ? ` · ${recentCount} recent` : ''}</span>
                    </div>
                    {players.map(({ line, prefix, isImmPrefix, name, title, tags, isDim }) => {
                        const rowTarget = found.find(entry =>
                            entry.context.toLowerCase() === name.toLowerCase()
                            || (line.context && entry.context.toLowerCase() === line.context.toLowerCase())
                        ) ?? {
                            id: `who:${name.toLowerCase()}`,
                            label: name,
                            keyword: name,
                            context: name,
                            category: 'cat-ally-remote',
                            group: 'online' as const,
                            scope: 'remote' as const,
                        };
                        const isSelected = Boolean(selected && selected.id === rowTarget.id);
                        return (
                            <div
                                key={line.id}
                                className={`mobile-people-who-row who-tui-row${isDim ? ' is-dim' : ''}${isSelected ? ' is-selected' : ''}`}
                                onClick={event => {
                                    event.stopPropagation();
                                    selectTarget(rowTarget);
                                }}
                            >
                                <div className="who-tui-left">
                                    <span className={`who-tui-prefix${isImmPrefix ? ' is-imm' : ''}`}>{prefix}</span>
                                    <span className="who-tui-name">{name}</span>
                                    {title && <span className="who-tui-title">{title}</span>}
                                </div>
                                {tags.length > 0 && (
                                    <div className="who-tui-tags">
                                        {tags.map((tag, idx) => (
                                            <span key={`${tag}-${idx}`} className="who-tui-tag" data-tag={tag.toLowerCase()}>
                                                {idx > 0 ? `· ${tag}` : tag}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>;
            })() : rows(found, 'No online players found.')}
        </div>
        {view === 'group' && adding && <div className="mobile-people-actions" role="group" aria-label="Add group member">
            <div className="mobile-people-heading">People in the room</div>
            {addCommand && addTargets.length ? addTargets.map(target => <button key={target.id} type="button" onClick={event => { onAction(addCommand, target, event); setAdding(false); }}>{target.label}</button>) : <p className="mobile-people-empty">No eligible people in the room.</p>}
        </div>}
        {selected && <div className="mobile-people-selection-actions" role="group" aria-label={`Actions for ${selected.label}`}>
            <span className="who-selection-name">{selected.label}</span>
            <div className="who-selection-buttons">
                {actions.length ? actions.map(button => <button key={button.id} type="button" style={{ color: getCommandTextColor(button.command, button.setId) }} onClick={event => { onAction(button, selected, event); setSelected(null); }}>{button.label.replace(/\s*%n.*/i, '')}</button>) : <p className="mobile-people-empty">No actions available.</p>}
                <button type="button" className="who-selection-clear" onClick={() => setSelected(null)}>Clear</button>
            </div>
        </div>}
    </section>;
};
