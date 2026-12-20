/** @file TerminalTargetLane.tsx — Shared target heading and rows for swipe and browse. */
import type { MouseEvent, ReactNode } from 'react';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { getTerminalCommandShortLabel, type TerminalTileId } from '../../utils/mobileTerminalDeck';
import { gearTargetLabel } from '../../utils/gearTargetLabel';
import { formatNumberedTargetLabel } from '../../utils/numberedTargetLabel';
import { getCommandTextColor } from '../../utils/swipeCommandColors';

// --- Selected command ---
export function TerminalTargetHeading({ command, targetless, children, showCommand = true }: {
    command: CustomButton | null; targetless: boolean; children: ReactNode; showCommand?: boolean;
}) {
    return <header className="mobile-terminal-targets-header">
        {showCommand && <span className="mobile-terminal-targets-cmd" style={{ color: command ? getCommandTextColor(command.command, command.setId) : undefined }}>
            {command ? getTerminalCommandShortLabel(command) : 'Targets'}{command && !targetless ? ' →' : ''}
        </span>}
        {children}
    </header>;
}

// --- Entity and equipment labels ---
export function TerminalTargetRow({ entry, tileId, selected, fired, color, showSource, onClick }: {
    entry: CommandActionTargetEntry; tileId: TerminalTileId; selected: boolean; fired: boolean;
    color?: string; showSource: boolean; onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
    const gear = tileId === 'equipped' && entry.gearRow;
    const slot = gear && (entry.group === 'worn' ? gear.slotLabel || gear.slot || 'worn' : showSource ? 'inv' : '');
    const label = gear ? gearTargetLabel(gear.name)
        : tileId === 'inventory' || tileId === 'equipped' ? gearTargetLabel(entry.label) : entry.label;
    const meta = entry.hasDoor ? (entry.isLocked ? 'locked' : entry.isClosed ? 'closed' : 'open')
        : !showSource ? ''
        : entry.group === 'inventory' ? 'inv'
        : entry.group === 'worn' ? 'worn'
        : entry.group === 'objects' && entry.id !== 'command-panel-room' ? 'ground'
        : entry.group === 'npcs' ? 'npc'
        : entry.group === 'players' && entry.id !== 'command-panel-self' ? 'pc' : '';
    const text = <>{selected || fired ? '› ' : ''}{formatNumberedTargetLabel(label, entry.context)}</>;
    return <button type="button" data-terminal-target={entry.id} aria-pressed={selected}
        className={`mobile-terminal-row${selected ? ' is-selected' : ''}${fired ? ' is-fired' : ''}`} onClick={onClick}>
        {gear ? <span className="mobile-terminal-row-equip">
            {slot && <span className="mobile-terminal-slot">&lt;{slot}&gt;</span>}
            <span className={`mobile-terminal-item-name${entry.group === 'inventory' ? ' is-inv' : ''}`} style={{ color }}>{text}</span>
        </span> : <span className="mobile-terminal-row-main" style={{ color }}>{text}</span>}
        {!gear && meta && <span className="mobile-terminal-row-meta">{meta}</span>}
    </button>;
}
