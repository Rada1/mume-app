/** @file DesktopMapMovementPad.tsx — Shared movement controls beside desktop command categories. */
import React from 'react';
import { createPortal } from 'react-dom';
import { MovementPad } from '../HUD/MovementPad';
import { useDesktopMapMovement } from '../../hooks/useDesktopMapMovement';
import '../HUD/CommandTreeMovement.css';
import './DesktopMapMovementPad.css';
import { useDesktopMapMovementMenu } from '../../hooks/useDesktopMapMovementMenu';
import { DesktopMapMovementMenu } from './DesktopMapMovementMenu';
import { useDesktopMovementDock } from '../../hooks/useDesktopMovementDock';
import { useDesktopObsidianDock } from '../../hooks/useObsidianCharacterDock';

// --- Movement Controls Section ---
export const DesktopMapMovementPad = () => {
    const movement = useDesktopMapMovement();
    const menu = useDesktopMapMovementMenu(() => movement.preview(null));
    const dock = useDesktopMovementDock();
    const requiresDock = useDesktopObsidianDock(false);
    if (!movement.visible || (requiresDock && !dock)) return null;
    const inTerminalDeck = dock?.classList.contains('desktop-terminal-movement-slot');
    const pad = <div className={`desktop-map-movement-pad${dock ? ' is-docked' : ''}`} onMouseLeave={inTerminalDeck ? undefined : menu.scheduleClose} onMouseEnter={menu.cancelClose}>
        <MovementPad layout="menu" onCommand={command => {movement.move(command); menu.close();}} onPreviewDirection={movement.preview}
            resolveGridSwipe={inTerminalDeck ? (cell, direction) => { const detail = { cell, direction, command: null as string | null }; dock?.dispatchEvent(new CustomEvent('mume:desktop-movement-swipe-preview', { detail })); return detail.command; } : undefined}
            onGridSwipe={inTerminalDeck ? (cell, direction) => dock?.dispatchEvent(new CustomEvent('mume:desktop-movement-swipe', { detail: { cell, direction } })) : undefined}
            onDirectionHover={inTerminalDeck ? undefined : menu.show}
            onFollowHover={inTerminalDeck ? undefined : element => {movement.preview('follow'); menu.show('follow', element);}}
            onDirectionBrowse={inTerminalDeck ? (direction, element) => { if (menu.menu?.direction === direction) menu.close(); else menu.show(direction, element); } : undefined}
            onFollowClick={event => {movement.follow(event); menu.close();}}
            onLookClick={inTerminalDeck ? () => {movement.move('look'); menu.close();} : undefined}
            onLookBrowse={inTerminalDeck ? () => {menu.close(); dock?.dispatchEvent(new Event('mume:desktop-view-browse'));} : undefined}
            ariaLabel="Desktop map movement"/>
    </div>;
    return <>{dock ? createPortal(pad, dock) : pad}
    {menu.menu && createPortal(<div className={`desktop-map-movement-menu command-tree-v2${menu.menu.inTerminalDeck ? ' is-terminal-deck-menu' : ''}`} style={menu.menu.style}
        onMouseEnter={menu.cancelClose} onMouseLeave={menu.menu.inTerminalDeck ? undefined : menu.scheduleClose}>
        <DesktopMapMovementMenu direction={menu.menu.direction} onExecuted={menu.close}/>
    </div>, document.body)}</>;
};
