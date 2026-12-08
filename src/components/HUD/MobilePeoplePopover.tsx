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
            {view === 'group' ? groupEntries.length ? <table className="mobile-people-group-table" aria-label="Group members">
                <thead><tr><th>Group Member</th><th>Hits</th><th>Mana</th><th>Moves</th><th>State</th><th><div className="mobile-people-room-header"><span>Room</span><button type="button" className="mobile-people-add" aria-label="Add group member" aria-expanded={adding} onClick={() => { setSelected(null); setAdding(!adding); }}>Add</button></div></th></tr></thead>
                <tbody>{groupEntries.map(entry => {
                    const member = entry.groupMember;
                    return <tr key={entry.id} className={selected?.id === entry.id ? 'is-selected' : undefined} onClick={event => { onSelectMember?.(); setAdding(false); selectTarget(entry); }}><td><button type="button" aria-pressed={selected?.id === entry.id}>{member ? getGroupMemberName(member) : entry.label}</button></td>
                        <td className="mobile-people-vital">{member ? getGroupMemberHits(member) : ''}</td>
                        <td className="mobile-people-vital">{member ? getGroupMemberMana(member) : ''}</td>
                        <td className="mobile-people-vital">{member ? getGroupMemberMoves(member) : ''}</td>
                        <td>{member ? getGroupMemberState(member) : ''}</td><td>{displayRoom(member?.room)}</td></tr>;
                })}</tbody>
            </table> : <p className="mobile-people-empty">No group members.</p> : whoLines.length ? <div className="mobile-people-who" onClick={event => {
                const name = (event.target as HTMLElement).closest<HTMLElement>('.inline-btn')?.dataset.context;
                const target = name && found.find(entry => entry.context.toLowerCase() === name.toLowerCase());
                if (target) { event.stopPropagation(); selectTarget(target); }
            }}>{whoLines.map(line => {
                const rowTarget = found.find(entry => (line.context && entry.context.toLowerCase() === line.context.toLowerCase()) || new RegExp(`\\b${entry.context.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(line.text));
                const isSelected = Boolean(selected && rowTarget && selected.id === rowTarget.id);
                return <div key={line.id} className={`mobile-people-who-row${isSelected ? ' is-selected' : ''}`} onClick={event => {
                    if (!rowTarget || (event.target as HTMLElement).closest('.inline-btn')) return;
                    event.stopPropagation(); selectTarget(rowTarget);
                }}><LineItem line={line} /></div>;
            })}</div> : rows(found, 'No online players found.')}
        </div>
        {view === 'group' && adding && <div className="mobile-people-actions" role="group" aria-label="Add group member">
            <div className="mobile-people-heading">People in the room</div>
            {addCommand && addTargets.length ? addTargets.map(target => <button key={target.id} type="button" onClick={event => { onAction(addCommand, target, event); setAdding(false); }}>{target.label}</button>) : <p className="mobile-people-empty">No eligible people in the room.</p>}
        </div>}
        {selected && <div className="mobile-people-selection-actions" role="group" aria-label={`Actions for ${selected.label}`}>
            <button type="button" onClick={() => setSelected(null)}>Clear</button>
            {actions.length ? actions.map(button => <button key={button.id} type="button" style={{ color: getCommandTextColor(button.command, button.setId) }} onClick={event => { onAction(button, selected, event); setSelected(null); }}>{button.label.replace(/\s*%n.*/i, '')}</button>) : <p className="mobile-people-empty">No actions available.</p>}
        </div>}
    </section>;
};
