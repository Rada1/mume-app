/** @file MobileGroupControl.tsx — Group status and quick group commands in the mobile state row. */
import React from 'react';
import { createPortal } from 'react-dom';
import { useMobileGroupControl } from '../../hooks/useMobileGroupControl';
import { useGame } from '../../context/GameContext';
import { groupMemberCommandTarget } from '../../hooks/useRoomEntitiesPanel';
import { getGroupMemberName, getGroupMemberHits, getGroupMemberMana, getGroupMemberMoves, getGroupMemberState } from '../../utils/groupMemberStatus';
import { ObsidianMobileCharacterPanel } from './ObsidianMobileCharacterPanel';
import { useSettingsStore } from '../../stores/useSettingsStore';
import './MobileStateControls.css';

// --- Render Section ---
export function MobileGroupControl({ dock = false, active = true, onActivate, panel }: {
    dock?: boolean;
    active?: boolean;
    onActivate?: () => void;
    panel?: { id: string; open: boolean; setOpen: (open: boolean) => void };
}) {
    const control = useMobileGroupControl(active, panel);
    const { members } = control.entities;
    return <div className={dock ? 'command-tree-quick-state' : 'this-is-you-pill-wrapper'}>
        <button ref={control.anchor} type="button" className={dock ? 'group-state-button' : `this-is-you-pill${control.open ? ' is-active' : ''}`}
            disabled={control.disabled} aria-expanded={control.open} aria-haspopup={panel ? 'dialog' : true} aria-controls={panel?.id}
            onPointerEnter={event => { if (event.pointerType === 'mouse') onActivate?.(); control.hoverEnter(event); }} onPointerLeave={control.hoverLeave}
            onPointerDown={control.pointerDown} onPointerMove={control.pointerMove}
            onPointerUp={() => control.pointerEnd(false)} onPointerCancel={() => control.pointerEnd(true)}
            onLostPointerCapture={() => control.pointerEnd(true)} onClick={() => { onActivate?.(); control.click(); }}>
            {dock ? <>Group<small>{members.length} {members.length === 1 ? 'member' : 'members'}</small></> : <>
                <span className="this-is-you-pill-category">Group:</span>
                <strong className="this-is-you-pill-value">{members.length} {members.length === 1 ? 'member' : 'members'}</strong>
            </>}
        </button>
        {control.open && (panel ? <ObsidianMobileCharacterPanel id={panel.id} title="Group" onClose={() => panel.setOpen(false)}>
            <div className="obsidian-group-contents"><GroupControlContents control={control} /></div>
        </ObsidianMobileCharacterPanel> : createPortal(<div ref={control.menu} className="mobile-group-popover" style={control.position} aria-label="Group targets" onPointerEnter={control.hoverEnter} onPointerLeave={control.hoverLeave}>
            <GroupControlContents control={control} />
        </div>, document.body))}
    </div>;
}

export function DockedGroupContents({ onClose }: { onClose: () => void }) {
    const control = useMobileGroupControl(false);
    return <div className="obsidian-group-contents"><GroupControlContents control={control} onSelect={onClose} /></div>;
}

function GroupControlContents({ control, onSelect }: { control: ReturnType<typeof useMobileGroupControl>; onSelect?: () => void }) {
    const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
    const game = useGame();
    const [selected, setSelected] = React.useState<{ target: string; label: string; isMember: boolean; state?: string } | null>(null);
    const { members, otherEntities, colorFor } = control.entities;
    const select = (target: string) => { control.select(target); onSelect?.(); };
    const runAction = (cmd: string) => {
        if (!game.isSpectateMode) {
            game.executeCommand(cmd, false, false, false, false, { fromUi: true, shouldFocus: false });
            game.triggerHaptic?.(10);
        }
    };
    if (isRetro) {
        const toggleSel = (next: { target: string; label: string; isMember: boolean; state?: string }) =>
            setSelected(prev => prev && prev.target === next.target && prev.isMember === next.isMember ? null : next);
        return <div className="retro-group-shell">
            <div className="retro-group-scroll">
                <div className="mobile-group-section retro-group-section" role="group" aria-label="In your group">
                    <div className="retro-group-ledger-head" aria-hidden="true">
                        <span className="retro-grp-name">MEMBER</span>
                        <span className="retro-grp-stat is-hp-col">HP</span>
                        <span className="retro-grp-stat is-mn-col">MN</span>
                        <span className="retro-grp-stat is-mv-col">MV</span>
                    </div>
                    {members.map((member, index) => {
                        const name = getGroupMemberName(member);
                        const target = groupMemberCommandTarget(member, control.entities.entries);
                        const isSel = selected?.target === target && selected.isMember;
                        return <React.Fragment key={String(member.id || `${name}-${index}`)}>
                            <button type="button" data-group-target={target} aria-pressed={isSel}
                                className={`mobile-group-target mobile-group-member retro-group-row${control.heldTarget === target || isSel ? ' is-held' : ''}`}
                                onClick={() => toggleSel({ target, label: name, isMember: true, state: getGroupMemberState(member) || undefined })}>
                                <span className="retro-grp-name">{name}</span>
                                <span className="retro-grp-stat is-hp-col is-hp">{getGroupMemberHits(member) || '—'}</span>
                                <span className="retro-grp-stat is-mn-col is-mn">{getGroupMemberMana(member) || '—'}</span>
                                <span className="retro-grp-stat is-mv-col is-mv">{getGroupMemberMoves(member) || '—'}</span>
                            </button>
                            {isSel && <div className="retro-inline-accordion">
                                <span className="retro-accordion-branch" aria-hidden="true">└─</span>
                                <div className="retro-group-footer-acts">
                                    <button type="button" className="retro-grp-act is-green" onClick={() => runAction(`assist ${target}`)}>Assist</button>
                                    <button type="button" className="retro-grp-act is-amber" onClick={() => runAction(`rescue ${target}`)}>Rescue</button>
                                    <button type="button" className="retro-grp-act is-white" onClick={() => runAction(`look ${target}`)}>Look</button>
                                    <button type="button" className="retro-grp-act is-blue" onClick={() => runAction(`group ${target}`)}>Ungroup</button>
                                </div>
                            </div>}
                        </React.Fragment>;
                    })}
                    {!members.length && <div className="retro-group-empty">No group members.</div>}
                </div>
                <div className="mobile-group-section retro-group-section" role="group" aria-label="Others in the room">
                    <div className="retro-group-subhead">OTHERS IN THE ROOM</div>
                    {otherEntities.map(entry => {
                        const isSel = selected?.target === entry.context && !selected.isMember;
                        return <React.Fragment key={entry.id}>
                            <button type="button" data-group-target={entry.context} aria-pressed={isSel}
                                className={`mobile-group-target retro-group-row${control.heldTarget === entry.context || isSel ? ' is-held' : ''}`}
                                onClick={() => toggleSel({ target: entry.context, label: entry.label, isMember: false })}>
                                <span className="retro-grp-name" style={{ color: colorFor(entry.category) }}>{entry.label}</span>
                            </button>
                            {isSel && <div className="retro-inline-accordion">
                                <span className="retro-accordion-branch" aria-hidden="true">└─</span>
                                <div className="retro-group-footer-acts">
                                    <button type="button" className="retro-grp-act is-white" onClick={() => runAction(`look ${entry.context}`)}>Look</button>
                                    <button type="button" className="retro-grp-act is-amber" onClick={() => runAction(`consider ${entry.context}`)}>Consider</button>
                                    <button type="button" className="retro-grp-act is-green" onClick={() => runAction(`follow ${entry.context}`)}>Follow</button>
                                    <button type="button" className="retro-grp-act is-blue" onClick={() => runAction(`group ${entry.context}`)}>Group</button>
                                </div>
                            </div>}
                        </React.Fragment>;
                    })}
                    {!otherEntities.length && <div className="retro-group-empty">No other players or NPCs in the room.</div>}
                </div>
            </div>
        </div>;
    }
    return <>
            <div className="mobile-group-section" role="group" aria-label="In your group">
            <div className="mobile-group-heading">In your group</div>
            {members.map((member, index) => {
                const name = getGroupMemberName(member);
                const target = groupMemberCommandTarget(member, control.entities.entries);
                return <button type="button" key={String(member.id || `${name}-${index}`)} data-group-target={target}
                    className={`mobile-group-target mobile-group-member${control.heldTarget === target ? ' is-held' : ''}`} onClick={() => select(target)}>
                    <span className="mobile-group-member-name">{name}</span>
                    <small><span className="group-member-vital"><span>HP </span><strong>{getGroupMemberHits(member) || '—'}</strong></span><span className="group-member-vital"><span>Mana </span><strong>{getGroupMemberMana(member) || '—'}</strong></span><span className="group-member-vital"><span>Moves </span><strong>{getGroupMemberMoves(member) || '—'}</strong></span>
                    <span className="group-member-position">{getGroupMemberState(member) || '—'}</span><span className="group-member-location">{member.room || '—'}</span></small>
                </button>;
            })}
            {!members.length && <div className="mobile-group-empty">No group members.</div>}
            </div>
            <div className="mobile-group-section" role="group" aria-label="Others in the room">
            <div className="mobile-group-heading">Others in the room</div>
            {otherEntities.map(entry => <button type="button" key={entry.id} data-group-target={entry.context}
                className={`mobile-group-target${control.heldTarget === entry.context ? ' is-held' : ''}`} onClick={() => select(entry.context)}>
                <span style={{ color: colorFor(entry.category) }}>{entry.label}</span>
            </button>)}
            {!otherEntities.length && <div className="mobile-group-empty">No other players or NPCs in the room.</div>}
            </div>
    </>;
}
