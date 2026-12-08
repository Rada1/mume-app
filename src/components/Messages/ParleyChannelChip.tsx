/** @file ParleyChannelChip.tsx — Shared channel chip with cascading recipient menus. */
import React from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle } from 'lucide-react';
import type { ParleyChannelChipProps } from '../../types/commandChat';
import { getChatChannelColor } from '../../utils/chatWindowUtils';
import { useParleyChannelMenu, isDirectedParleyChannel } from '../../hooks/useParleyChannelMenu';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getInlineGlowColor } from '../../utils/inlineActionModel';
import { useGame } from '../../context/GameContext';
import { useParleyMobileBounds } from '../../hooks/useParleyMobileBounds';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import './ParleyChannelChip.css';
// --- Render Section ---
export const ParleyChannelChip: React.FC<ParleyChannelChipProps> = props => {
    const menu = useParleyChannelMenu(props);
    const settings = useSettingsStore();
    const { viewport } = useGame();
    const tutorialCommand = useTutorialHintCommand();
    const mobileBounds = useParleyMobileBounds(menu.open, Boolean(viewport?.isMobile), Boolean(viewport?.isLandscape));
    const color = getChatChannelColor(menu.open && menu.preview ? menu.preview : props.command);
    const choosingRecipient = isDirectedParleyChannel(menu.preview);
    const recipients = <>
        {!props.aboveCommandBar && <button type="button" className="parley-back" onClick={menu.clearPreview}>‹ Channels</button>}
        {menu.recipients.map(entry => <button type="button" key={entry.key} onClick={() => menu.choose(menu.preview as ParleyChannelChipProps['command'], entry.value)}
            style={{ color: getInlineGlowColor(entry.category, settings.inlineCategories, { player:settings.playerColor, ally:settings.playerColor, npc:settings.npcColor, enemy:settings.enemyColor, neutral:settings.neutralColor }, settings.theme) }} title={entry.label}>{entry.label}</button>)}
        {!menu.recipients.length && <p>No recipients available.</p>}
    </>;
    const channels = <>
        {menu.orderedChannels.map(channel => <button type="button" key={channel}
            aria-pressed={props.command === channel}
            aria-expanded={props.aboveCommandBar && isDirectedParleyChannel(channel) ? menu.preview === channel : undefined}
            className={!viewport?.isMobile && !props.aboveCommandBar && ['whisper', 'yell', 'narrate', 'pray'].includes(channel) ? 'parley-channel-group-start' : undefined}
            data-channel={channel}
            style={props.command === channel || menu.preview === channel ? { backgroundColor: `color-mix(in srgb, ${getChatChannelColor(channel)} 18%, transparent)`, boxShadow: `inset 0 -1px 0 color-mix(in srgb, ${getChatChannelColor(channel)} 70%, transparent)` } : undefined}
            data-tutorial-highlight={tutorialCommand === 'say yes' && channel === 'say' && props.command !== 'say' || undefined}
            onClick={() => {
                if (!isDirectedParleyChannel(channel)) menu.choose(channel);
                else if (props.aboveCommandBar && menu.preview === channel) menu.clearPreview();
                else menu.previewChannel(channel);
            }}>
            <span style={{ color: getChatChannelColor(channel) }}>{channel}</span>{isDirectedParleyChannel(channel) && <span aria-hidden="true">›</span>}
        </button>)}
    </>;
    return <>
        <div ref={menu.anchorRef} className={`docked-parley-chip parley-channel-chip${props.iconOnly ? ' is-chat-icon' : ''}`} role="group" aria-label="Communication destination"
            style={{ '--parley-channel-color': color } as React.CSSProperties}>
            <button type="button" className="parley-action" disabled={props.disabled} aria-haspopup="dialog" aria-expanded={menu.open}
                data-tutorial-highlight={!props.disabled && tutorialCommand === 'say yes' && props.command !== 'say' && !menu.open || undefined}
                aria-label={props.iconOnly ? 'Choose chat channel' : `Chat channel: ${props.command}${props.target ? ` ${props.target}` : ''}`}
                title={props.iconOnly ? 'Choose chat channel' : 'Change chat channel'}
                onClick={() => {
                    if (menu.open) menu.close();
                    else menu.show();
                }} style={props.iconOnly ? undefined : { color }}>
                {props.iconOnly ? <MessageCircle size={16} aria-hidden="true" /> : <>{props.command === 'group' ? 'tell group' : props.command}{isDirectedParleyChannel(props.command) && ` ${props.target || '…'}`}</>}
            </button>
            {!props.iconOnly && props.onClear && <button type="button" className="parley-clear" aria-label="Return to command input" onClick={() => { menu.close(); props.onClear?.(); }}>×</button>}
        </div>
        {props.aboveCommandBar && menu.open && <div ref={menu.menuRef} className="parley-command-bar-picker" role="dialog" aria-label="Communication"
            style={{ '--parley-channel-color': color } as React.CSSProperties}>
            {choosingRecipient && <section className="parley-branch-menu parley-command-recipients" aria-label={`${menu.preview} recipients`}>{recipients}</section>}
            <section className="parley-branch-menu parley-command-channels" aria-label="Communication channels">{channels}</section>
        </div>}
        {!props.aboveCommandBar && menu.open && (!viewport?.isMobile || mobileBounds) && createPortal(<div ref={menu.menuRef} className={`parley-communication-popover${viewport?.isMobile ? ' is-mobile' : ''}${mobileBounds?.landscape ? ' is-split' : ''}`} style={mobileBounds ? (mobileBounds.landscape ? {} : mobileBounds.channels) : menu.position} role="dialog" aria-label="Communication">
            <section className="parley-branch-menu" style={mobileBounds?.landscape ? mobileBounds.channels : undefined} aria-label={choosingRecipient ? `${menu.preview} recipients` : 'Communication channels'}>
                {choosingRecipient ? recipients : channels}
            </section>
        </div>, document.body)}
    </>;
};
