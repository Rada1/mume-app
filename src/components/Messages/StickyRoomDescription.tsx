/** @file StickyRoomDescription.tsx — A retained room description shown only after its log copy leaves view. */
import React from 'react';

export function StickyRoomDescription({ description, compact }: { description: string; compact: boolean }) {
    return <div className={`room-description-merged sticky-room-description${compact ? ' is-compact' : ''}`}>
        {description}
    </div>;
}
