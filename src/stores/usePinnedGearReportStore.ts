/** @file usePinnedGearReportStore.ts - The gear report pinned beside live output. */
import { create } from 'zustand';

// --- Pinned report state ---
type Report = 'equipment' | 'inventory';
type PeopleView = 'group' | 'online' | 'nearby';
type Result = { command: string; lines: string[]; pending: boolean };
export const usePinnedGearReportStore = create<{
    report: Report | null;
    peopleOpen: boolean;
    desktopDeckMinimized: boolean;
    desktopRightPanelHidden: boolean;
    toggleDesktopDeckMinimized: () => void;
    toggleDesktopRightPanel: () => void;
    setPeopleOpen: (open: boolean) => void;
    results: Record<Report, Result[]>;
    peopleResults: Record<PeopleView, Result[]>;
    pending: { report: Report | PeopleView; command: string } | null;
    toggle: (report: Report) => void;
    close: () => void;
    beginAction: (command: string) => void;
    beginPeopleAction: (view: PeopleView, command: string) => void;
    finishAction: (command: string, lines: string[]) => void;
}>(set => ({
    report: null,
    peopleOpen: false,
    desktopDeckMinimized: false,
    desktopRightPanelHidden: false,
    toggleDesktopDeckMinimized: () => set(state => ({ desktopDeckMinimized: !state.desktopDeckMinimized })),
    toggleDesktopRightPanel: () => set(state => ({ desktopRightPanelHidden: !state.desktopRightPanelHidden })),
    setPeopleOpen: peopleOpen => set(peopleOpen ? { peopleOpen, report: null } : { peopleOpen }),
    results: { equipment: [], inventory: [] },
    peopleResults: { group: [], online: [], nearby: [] },
    pending: null,
    toggle: report => set(state => ({ report: state.report === report ? null : report, peopleOpen: false })),
    close: () => set({ report: null }),
    beginAction: command => set(state => {
        if (!state.report) return state;
        const report = state.report;
        return { pending: { report, command }, results: { ...state.results,
            [report]: [{ command, lines: [], pending: true }] } };
    }),
    beginPeopleAction: (view, command) => set(state => ({ pending: { report:view, command }, peopleResults: { ...state.peopleResults,
        [view]: [{ command, lines: [], pending:true }] } })),
    finishAction: (command, lines) => set(state => {
        if (!state.pending || state.pending.command.trim().toLowerCase() !== command.trim().toLowerCase()) return state;
        const report = state.pending.report;
        if (report === 'group' || report === 'online' || report === 'nearby') {
            const entries = [...state.peopleResults[report]];
            let index = entries.length - 1;
            while (index >= 0 && (!entries[index].pending || entries[index].command !== state.pending.command)) index--;
            if (index >= 0) entries[index] = { ...entries[index], lines, pending:false };
            return { pending:null, peopleResults:{ ...state.peopleResults, [report]:entries } };
        }
        const entries = [...state.results[report]];
        let index = entries.length - 1;
        while (index >= 0 && (!entries[index].pending || entries[index].command !== state.pending.command)) index--;
        if (index >= 0) entries[index] = { ...entries[index], lines, pending: false };
        return { pending: null, results: { ...state.results, [report]: entries } };
    }),
}));
