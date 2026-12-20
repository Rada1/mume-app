/** @file desktopCombatRoster.ts — Health, mana, and move rows in the desktop status rail. */
export interface DesktopCombatRosterVital {
    value: string;
    percent: number | null;
}

export interface DesktopCombatRosterRow {
    id: string;
    name: string;
    health: string;
    percent: number | null;
    kind: 'opponent' | 'group';
    isNpc?: boolean;
    mana?: DesktopCombatRosterVital;
    moves?: DesktopCombatRosterVital;
    details?: { label: string; value: string }[];
}
