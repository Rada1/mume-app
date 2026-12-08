/** @file CommandTreeMovement.tsx — Inline directional pad for the Movement section. */
import React from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useCommandTreeMovement } from '../../hooks/useCommandTreeMovement';
import { MovementPad } from './MovementPad';
import './CommandTreeMovement.css';
import type { SwipeDirection } from '../../types';
// --- Render Section ---
export const CommandTreeMovement = ({controller, onCommandExecuted, onDirectionHold, onDirectionRelease, heldDirection, onFollowClick, onFollowHold, onFollowRelease, followTargetsOpen, onLookClick, onLookHold, onLookRelease, lookTargetsOpen, onFleeHold, onFleeRelease, fleeTargetsOpen, onGridSwipe, resolveGridSwipe, onGridSwipeHold, onGridSwipeHoldRelease}: {controller: ReturnType<typeof useCommandTreeController>; onCommandExecuted?: () => void; onDirectionHold?: (direction: string) => void; onDirectionRelease?: (direction: string) => void; heldDirection?: string | null; onFollowClick?: (event: React.MouseEvent<HTMLButtonElement>) => void; onFollowHold?: () => void; onFollowRelease?: (canceled: boolean) => void; followTargetsOpen?: boolean; onLookClick?: (event: React.MouseEvent<HTMLButtonElement>) => void; onLookHold?: () => void; onLookRelease?: (canceled: boolean) => void; lookTargetsOpen?: boolean; onFleeHold?: () => void; onFleeRelease?: (canceled: boolean) => void; fleeTargetsOpen?: boolean; onGridSwipe?: (cell: string, direction: SwipeDirection) => void; resolveGridSwipe?: (cell: string, direction: SwipeDirection) => string | null; onGridSwipeHold?: (cell: string, command: string) => boolean; onGridSwipeHoldRelease?: (canceled: boolean) => void}) => {
    const movement = useCommandTreeMovement(controller);
    return <div className="command-tree-movement-pad" aria-label="Movement directions">
        <MovementPad layout="menu" onPreviewDirection={direction => controller.game.setCommandPreview?.(direction || 'move')}
            onCommand={command => {movement.move(command); onCommandExecuted?.();}} disabled={movement.disabled}
            onDirectionHold={onDirectionHold} onDirectionRelease={onDirectionRelease} heldDirection={heldDirection}
            onFollowClick={onFollowClick} onFollowHold={onFollowHold} onFollowRelease={onFollowRelease} followTargetsOpen={followTargetsOpen}
            onLookClick={onLookClick} onLookHold={onLookHold} onLookRelease={onLookRelease} lookTargetsOpen={lookTargetsOpen}
            onFleeHold={onFleeHold} onFleeRelease={onFleeRelease} fleeTargetsOpen={fleeTargetsOpen} onGridSwipe={onGridSwipe} resolveGridSwipe={resolveGridSwipe} onGridSwipeHold={onGridSwipeHold} onGridSwipeHoldRelease={onGridSwipeHoldRelease}/>
    </div>;
};
