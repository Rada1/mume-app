/** @file MobileChatPopover.tsx - Full-width chat history with channel commands and recipient choices. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { getTerminalVerbGroups } from '../../utils/mobileTerminalDeck';
import { useWhoListRefresh } from '../../hooks/useWhoListRefresh';
import { useInputStore } from '../../stores/useInputStore';
import { getChatChannelColor } from '../../utils/chatWindowUtils';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getInlineGlowColor } from '../../utils/inlineActionModel';
import './MobileChatPopover.css';

const directed = (command: string) => /^(?:tell|whisper|ask)\b/i.test(command.trim()) && !/^tell\s+group\b/i.test(command.trim());

// --- Chat workspace ---
export const MobileChatPopover = ({ controller, tile, getTargets, onQuick, onPair, onClose }: {
    controller: ReturnType<typeof useCommandTreeController>; tile: MobileTerminalTile;
    getTargets: (button: CustomButton) => CommandActionTargetEntry[];
    onQuick: (button: CustomButton, event: React.MouseEvent) => void;
    onPair: (button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onClose: () => void;
}) => {
    const groups = useMemo(() => getTerminalVerbGroups('chat', tile.commands.filter(button => !/^(?:sing|shout|whisper|ask)(?:\s|$)/i.test(button.command.trim())))
        .filter(group => group.commands.length), [tile.commands]);
    const initialTarget = controller.game.parley?.active ? controller.game.parley.target : null;
    const initialCommand = controller.game.parley?.active ? controller.game.parley.command : 'none';
    const [selected, setSelected] = useState<CustomButton | null>(() => initialTarget ? tile.commands.find(button => button.command.trim().split(/\s+/)[0].toLowerCase() === initialCommand) || null : null);
    const [chosenTarget, setChosenTarget] = useState<string | null>(initialTarget);
    const [recipientsExpanded, setRecipientsExpanded] = useState(!initialTarget);
    const lastTouch = useRef(0);
    const activate = (event: React.PointerEvent<HTMLButtonElement>, action: () => void) => {
        if (document.activeElement?.id !== 'mud-input') return;
        event.preventDefault();
        if (event.pointerType === 'touch') { lastTouch.current = Date.now(); action(); }
    };
    const click = (action: () => void) => {
        if (lastTouch.current && Date.now() - lastTouch.current < 750) { lastTouch.current = 0; return; }
        action();
    };
    const chooseCommand = (button: CustomButton, event: React.MouseEvent) => {
        if (directed(button.command)) {
            const btn = event.currentTarget as HTMLElement | null;
            const host = btn?.closest('.mobile-chat-popover');
            if (btn && host) {
                const left = Math.max(0, Math.round(btn.getBoundingClientRect().left - host.getBoundingClientRect().left));
                setAnchorLeft(left);
            }
            setSelected(current => current?.command === button.command ? null : button);
            setChosenTarget(null); setRecipientsExpanded(true);
            controller.game.setParley?.(current => ({ ...current, active: true, mode: 'parley', command: 'tell', target: null }));
        } else {
            const draft = useInputStore.getState().input;
            setSelected(null); setChosenTarget(null); onQuick(button, event); useInputStore.getState().setInput(draft);
        }
    };
    const [anchorLeft, setAnchorLeft] = useState<number | null>(null);
    const refreshWho = useWhoListRefresh(controller.game.whoList || [], controller.game.executeCommand, true);
    useEffect(() => { if (selected && /^tell\b/i.test(selected.command.trim())) refreshWho(); }, [selected, refreshWho]);
    const targets = selected ? getTargets(selected) : [];
    const settings = useSettingsStore();
    const allyColor = getInlineGlowColor('cat-ally', settings.inlineCategories, { player: settings.playerColor, ally: settings.playerColor }, settings.theme);
    return <section className="mobile-chat-popover" aria-label="Chat">
        <div className="mobile-chat-command-row" role="group" aria-label="Chat commands">
            {groups.map((group, index) => <React.Fragment key={group.id}>
                {index > 0 && <span className="mobile-chat-command-separator" aria-hidden="true">|</span>}
                {group.commands.map(button => <button key={button.id} type="button"
                    style={{ color: getChatChannelColor(button.command.trim().split(/\s+/)[0]) }}
                    onPointerDown={event => activate(event, () => chooseCommand(button, event as unknown as React.MouseEvent))}
                    onTouchStart={event => { if (document.activeElement?.id === 'mud-input') event.preventDefault(); }}
                    aria-pressed={selected?.command === button.command || Boolean(controller.game.parley?.active && button.command.trim().split(/\s+/)[0].toLowerCase() === controller.game.parley.command)}
                    onClick={event => click(() => chooseCommand(button, event))}>{button.label.replace(/\s*%n.*/i, '')}</button>)}
            </React.Fragment>)}
        </div>
        {selected && <div className="mobile-chat-recipient-popover" style={anchorLeft !== null ? { left: anchorLeft, right: 'auto' } : undefined} role="group" aria-label={`${selected.label.replace(/\s*%n.*/i, '')} recipients`}>
            {chosenTarget && !recipientsExpanded ? <button type="button" className="mobile-chat-selected-recipient" style={{ color: chosenTarget.toLowerCase() === 'group' ? getChatChannelColor('tell') : allyColor }} aria-expanded="false"
                onPointerDown={event => { event.stopPropagation(); activate(event, () => setRecipientsExpanded(true)); }}
                onTouchStart={event => { if (document.activeElement?.id === 'mud-input') event.preventDefault(); }}
                onClick={() => click(() => setRecipientsExpanded(true))}>{chosenTarget} ▾</button> : <>
            <div className="mobile-chat-recipient-heading">Choose recipient <button type="button" aria-label="Close recipients" onPointerDown={event => activate(event, () => setSelected(null))}
                onTouchStart={event => { if (document.activeElement?.id === 'mud-input') event.preventDefault(); }} onClick={() => click(() => setSelected(null))}>×</button></div>
            <div className="mobile-chat-recipient-list">{targets.length ? targets.map(target => {
                const choose = (event: React.MouseEvent) => { const draft = useInputStore.getState().input; onPair(selected, target, event); useInputStore.getState().setInput(draft); setChosenTarget(target.label); setRecipientsExpanded(false); };
                return <button key={target.id} type="button" style={{ color: target.group === 'group' ? getChatChannelColor('tell') : allyColor }} onPointerDown={event => { event.stopPropagation(); activate(event, () => choose(event as unknown as React.MouseEvent)); }}
                    onTouchStart={event => { if (document.activeElement?.id === 'mud-input') event.preventDefault(); }} onClick={event => click(() => choose(event))}>{target.label}</button>;
            }) : <span>No recipients available.</span>}</div></>}
        </div>}
    </section>;
};
