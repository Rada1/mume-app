/** @file useMumeTwoInspectionStore.ts - Match typed panel requests to parser replies. */
import { create } from 'zustand';

// --- Logic Section: Command destinations ---
const aliases = {
    eq: 'equipment', equipment: 'equipment', inv: 'inventory', inventory: 'inventory',
    info: 'info', stat: 'stat', stats: 'stat', status: 'stat', st: 'stat', score: 'score', sc: 'score',
    who: 'who', wh: 'who', where: 'where', whe: 'where', wher: 'where',
} as const;
export function typedPanel(command: string) {
    const text = command.trim();
    const key = text.toLowerCase();
    if (Object.hasOwn(aliases, key)) return { view: aliases[key as keyof typeof aliases], target: 'You' };
    const match = /^(examine|exa|ex|consider|cons|con|look|l)\s+(.+)$/i.exec(text);
    if (!match) return;
    if (/^(look|l)$/i.test(match[1]) && /(?:^|\s)(?:board|bulletin|b|mail|mailbox|threads?|thread \d+)$/i.test(match[2])) return;
    return { view: /^con/i.test(match[1]) ? 'consider' as const : 'examine' as const,
        target: match[2].replace(/^(?:at|in|inside)\s+/i, '') };
}

// --- Logic Section: Request identity survives repeated commands ---
interface InspectionState {
    mounted: boolean; id: number; command: string; target: string; pending: boolean; lines: string[];
    view?: NonNullable<ReturnType<typeof typedPanel>>['view'];
    begin: (command: string, panel: NonNullable<ReturnType<typeof typedPanel>>) => void;
    finish: (command: string, lines: string[]) => void;
}
export const useMumeTwoInspectionStore = create<InspectionState>(set => ({
    mounted: false, id: 0, command: '', target: '', pending: false, lines: [],
    begin: (command, panel) => set(state => ({ ...panel, command, id: state.id + 1,
        pending: ['examine','consider','equipment','inventory','info'].includes(panel.view), lines: [] })),
    finish: (command, lines) => set(state => state.pending && state.command === command.trim()
        ? { pending: false, lines } : state),
}));
