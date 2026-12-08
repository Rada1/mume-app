/** @file mobileTerminalProtect.ts - Protect tile commands and learned Rescue availability. */
import type { CustomButton } from '../types';
import { createButton } from './buttonFactory';

// --- Command choices ---
export const getProtectTileCommands = (buttons: CustomButton[], hasRescue: boolean): CustomButton[] =>
    (hasRescue ? ['protect', 'rescue'] : ['protect']).map(verb =>
        buttons.find(button => new RegExp(`^${verb}(?:\\s|$)`, 'i').test(button.command.trim()))
        || createButton({ id: `mobile-protect-${verb}`, label: verb === 'protect' ? 'Protect' : 'Rescue', command: `${verb} %n`, setId: 'Warrior' }));
