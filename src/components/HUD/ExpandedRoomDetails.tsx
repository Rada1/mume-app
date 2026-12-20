/** @file ExpandedRoomDetails.tsx — Room heading, description and interactive occupants in the map header. */
import React from 'react';
import { useExpandedRoomDetails } from '../../hooks/useExpandedRoomDetails';
import { useExpandedRoomContents } from '../../hooks/useExpandedRoomContents';
import { TokenRenderer } from '../Messages/TokenRenderer';
import { sanitizeMumeHtml } from '../../utils/securityUtils';
import './ExpandedRoomDetails.css';

// --- Room display ---
export function ExpandedRoomDetails() {
    const room = useExpandedRoomDetails();
    const contents = useExpandedRoomContents();
    return <section className="expanded-room-details" aria-label="Current room">
        {room.name && <div className="expanded-room-heading">
            <span className="expanded-room-name" style={{ color: room.color }}>{room.name}</span>
            {room.details && <span className="expanded-room-zone"> ({room.details})</span>}
        </div>}
        {room.description && <p className="expanded-room-description">{room.description}</p>}
        {contents.exits.length > 0 && <nav className="expanded-room-exits" aria-label="Room exits">
            <span>Exits:</span> {contents.exits.map(({ key, label, door }) => <button type="button" key={key}
                onClick={() => contents.move(key, Boolean(door?.isClosed), Boolean(door?.isLocked))}
                title={door?.isClosed ? `${door.isLocked ? 'Unlock' : 'Open'} ${door.doorName || 'door'}` : `Go ${label.toLowerCase()}`}>
                {label}{door?.isClosed ? ` (${door.isLocked ? 'locked' : 'closed'})` : ''}
            </button>)}
        </nav>}
        {(contents.observedLines.length > 0 || contents.rows.length > 0) && <div className="expanded-room-entities" aria-label="Room entities">
            {contents.observedLines.length > 0 ? contents.observedLines.map(line => <div className="expanded-room-entity message-content" key={line.id}
                onClick={contents.onLogClick}
                onPointerDown={contents.onLogPointerDown}
                onPointerUp={contents.onLogPointerUp}>
                <TokenRenderer tokens={line.tokens} fallbackHtml={sanitizeMumeHtml(line.html)} isRoomContentsLine />
            </div>) : contents.rows.map(({ entry, label, description }) => <div className="expanded-room-entity" key={entry.id}>
                <button type="button" data-category={entry.category} onClick={event => contents.select(entry, event.currentTarget)}>{label}</button>
                {description && <> {description}</>}
            </div>)}
        </div>}
    </section>;
}
