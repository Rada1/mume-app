import { safeJsonStorage } from './safeStorage';
/**
 * @file useUIStore.ts
 * @description Zustand store for shared layout, drawer, and transient UI state.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PopoverState, DrawerType, ObjectDragState, QuickButton } from '../types';
import type { ControlsSubTabId, LegacySettingsTabId, SettingsTabId } from '../types/settingsNav';
import type { ArchiveEditorContext } from './useArchiveStore';
import { useActiveDockedPanelStore } from './useActiveDockedPanelStore';
import { useGearPanelStore } from './useGearPanelStore';
import { getInlineCategoryAxes } from '../utils/inlineCategoryAxes';

export interface SelectedTargetInfo {
    id: string;
    selectAll?: boolean;
    setId?: string;
    category?: string;
    context?: string;
    displayName?: string;
    keyword?: string;
    accentColor?: string;
    menuDisplay?: 'list' | 'dial';
    parentNoun?: string;
}

export interface MumeEditState {
    isOpen: boolean;
    title: string;
    text: string;
    key: string;
    mode: 'edit' | 'view';
    context: ArchiveEditorContext | null;
}

export interface UIState {
    // Current active drawer
    drawer: DrawerType;
    isDrawerPeeking: boolean;
    mapExpanded: boolean;
    popoverState: PopoverState | null;
    mumeEditState: MumeEditState;
    isNewbieMode: boolean;
    isSettingsOpen: boolean;
    isLibraryOpen: boolean;
    isButtonsOpen: boolean;
    isShaperOpen: boolean;
    isShaperAccessOpen: boolean;
    settingsTab: SettingsTabId;
    controlsSubTab: ControlsSubTabId;
    diagnosticLogs: string[];
    showReplayHud: boolean;
    characterTab: 'info' | 'practice' | 'quests';
    
    setManagerOpen: boolean;
    // Header Menu State
    isMenuOpen: boolean;
    isSetMenuOpen: boolean;
    menuView: 'main' | 'availableSets';
    mapMode: 'edit' | 'play';
    
    // Keyword Edit UI
    keywordEditState: { context: string; displayText: string } | null;
    keywordFailureBanner: { context: string; displayText: string } | null;
    selectedObjectIds: Set<string>;
    selectedTarget: SelectedTargetInfo | null;
    selectedObjects: SelectedTargetInfo[];
    objectDragState: ObjectDragState | null;
    managerSelectedSet: string | null;
    
    // Tab States for Drawers
    gearTab: 'worn' | 'inv' | 'vicinity';
    charTab: 'info' | 'quests' | 'skills' | 'achievements';

    // User-created quick buttons persist across refreshes and logins.
    quickButtons: QuickButton[];
    addQuickButton: (btn: { label: string; command: string; color?: string }) => void;
    removeQuickButton: (id: string) => void;

    // Shop panel
    isShopOpen: boolean;
    setIsShopOpen: (open: boolean) => void;
    shopItems: import('../types').ShopItem[];
    setShopItems: (items: import('../types').ShopItem[]) => void;
    shopVariantRequest: number | null;
    setShopVariantRequest: (num: number | null) => void;
    shopVariants: Record<number, import('../types').ShopVariant[]>;
    setShopVariants: (num: number, items: import('../types').ShopVariant[]) => void;
    heldShopAction: 'buy' | 'show' | 'compare' | 'sell' | 'value' | null;
    setHeldShopAction: (action: 'buy' | 'show' | 'compare' | 'sell' | 'value' | null) => void;
    compareFirstTarget: number | null;
    setCompareFirstTarget: (num: number | null) => void;
    shopBalance: string | null;
    setShopBalance: (balance: string | null) => void;
    shopBalanceRequested: boolean;
    setShopBalanceRequested: (v: boolean) => void;
    shopkeeperName: string | null;
    setShopkeeperName: (name: string | null) => void;

    // Actions
    setGearTab: (tab: 'worn' | 'inv' | 'vicinity') => void;
    setCharTab: (tab: 'info' | 'quests' | 'skills' | 'achievements') => void;
    
    setDrawer: (drawer: DrawerType) => void;
    setIsDrawerPeeking: (peeking: boolean) => void;
    setMapExpanded: (expanded: boolean) => void;
    
    setPopoverState: (state: PopoverState | null | ((previous: PopoverState | null) => PopoverState | null)) => void;
    setMumeEditState: (state: MumeEditState | ((prev: MumeEditState) => MumeEditState)) => void;
    setIsNewbieMode: (mode: boolean) => void;
    setIsSettingsOpen: (open: boolean) => void;
    setIsLibraryOpen: (open: boolean) => void;
    setIsButtonsOpen: (open: boolean) => void;
    setIsShaperOpen: (open: boolean) => void;
    setIsShaperAccessOpen: (open: boolean) => void;
    setSettingsTab: (tab: LegacySettingsTabId) => void;
    setControlsSubTab: (tab: ControlsSubTabId) => void;
    addDiagnosticLog: (msg: string) => void;
    setShowReplayHud: (show: boolean) => void;
    setKeywordEditState: (state: { context: string; displayText: string } | null) => void;
    setKeywordFailureBanner: (state: { context: string; displayText: string } | null) => void;
    setSelectedObjectIds: (ids: Set<string> | ((prev: Set<string>) => Set<string>)) => void;
    toggleObjectSelection: (info: SelectedTargetInfo) => void;
    clearObjectSelection: () => void;
    setObjectDragState: (state: ObjectDragState | null) => void;
    setManagerSelectedSet: (setId: string | null) => void;
    setIsSetManagerOpen: (open: boolean) => void;

    // Generic Updater
    setUI: (update: Partial<UIState> | ((prev: UIState) => UIState)) => void;
    closeAllPanels: () => void;
}

const defaultMumeEditState: MumeEditState = {
    isOpen: false,
    title: '',
    text: '',
    key: '',
    mode: 'edit',
    context: null
};

const isDesktopViewport = () => typeof window !== 'undefined' && window.innerWidth >= 1024;

const isDockedEditorState = (state: MumeEditState) => state.isOpen && ![
    'archive-reply', 'archive-compose', 'self-description', 'self-whois'
].includes(state.context?.kind ?? '');

export const useUIStore = create<UIState>()(persist((set, get) => ({
    drawer: isDesktopViewport() ? 'account' : 'none',
    isDrawerPeeking: false,
    mapExpanded: typeof window !== 'undefined' ? isDesktopViewport() : true,
    popoverState: null,
    selectedObjects: [],
    mumeEditState: defaultMumeEditState,
    isNewbieMode: false,
    isSettingsOpen: false,
    isLibraryOpen: false,
    isButtonsOpen: false,
    isShaperOpen: false,
    isShaperAccessOpen: false,
    settingsTab: 'general',
    controlsSubTab: 'macros',
    diagnosticLogs: [],
    showReplayHud: false,
    characterTab: 'info',
    setManagerOpen: false,
    isMenuOpen: false,
    isSetMenuOpen: false,
    menuView: 'main',
    mapMode: 'play',
    keywordEditState: null,
    keywordFailureBanner: null,
    selectedObjectIds: new Set<string>(),
    selectedTarget: null,
    objectDragState: null,
    managerSelectedSet: null,
    
    quickButtons: [],
    addQuickButton: ({ label, command, color }) => set((state) => ({
        quickButtons: [...state.quickButtons, { id: `qb-${Date.now()}`, label, command, ...(color ? { color } : {}) }]
    })),
    removeQuickButton: (id) => set((state) => ({
        quickButtons: state.quickButtons.filter(b => b.id !== id)
    })),

    isShopOpen: false,
    setIsShopOpen: (open) => {
        if (open) {
            useGearPanelStore.getState().setIsOpen(true);
            set({ isShopOpen: true });
        } else {
            set({ isShopOpen: false });
        }
        const activeStore = useActiveDockedPanelStore.getState();
        if (open) activeStore.setActivePanel('gear');
        else if (activeStore.activePanel === 'shop') activeStore.setActivePanel('gear');
    },
    shopItems: [],
    setShopItems: (items) => set({ shopItems: items }),
    shopVariantRequest: null,
    setShopVariantRequest: (num) => set({ shopVariantRequest: num }),
    shopVariants: {},
    setShopVariants: (num, items) => set((state) => ({ shopVariants: { ...state.shopVariants, [num]: items } })),
    heldShopAction: null,
    setHeldShopAction: (action) => set({ heldShopAction: action }),
    compareFirstTarget: null,
    setCompareFirstTarget: (num) => set({ compareFirstTarget: num }),
    shopBalance: null,
    setShopBalance: (balance) => set({ shopBalance: balance }),
    shopBalanceRequested: false,
    setShopBalanceRequested: (v) => set({ shopBalanceRequested: v }),
    shopkeeperName: null,
    setShopkeeperName: (name) => set({ shopkeeperName: name }),

    gearTab: 'worn',
    charTab: 'info',

    setGearTab: (tab) => set({ gearTab: tab }),
    setCharTab: (tab) => set({ charTab: tab }),

    setDrawer: (drawer) => set((state) => {
        const isMob = typeof window !== 'undefined' && (window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));
        if (isMob && drawer !== 'none' && drawer !== 'account') {
            return { drawer: 'none', mapExpanded: true };
        }
        return { drawer };
    }),
    setIsDrawerPeeking: (peeking) => set({ isDrawerPeeking: peeking }),
    setMapExpanded: (expanded) => set({ mapExpanded: expanded }),

    setPopoverState: (update) => set((state) => ({
        popoverState: typeof update === 'function' ? update(state.popoverState) : update
    })),
    setMumeEditState: (updater) => {
        const nextState = typeof updater === 'function' ? updater(get().mumeEditState) : updater;
        set({ mumeEditState: nextState });
        const activeStore = useActiveDockedPanelStore.getState();
        if (isDockedEditorState(nextState)) activeStore.setActivePanel('editor');
        else if (activeStore.activePanel === 'editor') activeStore.setActivePanel(null);
    },
    setIsNewbieMode: (mode) => set({ isNewbieMode: mode }),
    setIsSettingsOpen: (open) => set({ isSettingsOpen: open }),
    setIsLibraryOpen: (open) => set({ isLibraryOpen: open }),
    setIsButtonsOpen: (open) => set({ isButtonsOpen: open }),
    setIsShaperOpen: (open) => set({ isShaperOpen: open }),
    setIsShaperAccessOpen: (open) => set({ isShaperAccessOpen: open }),
    setSettingsTab: (tab) => {
        if (tab === 'actions') set({ settingsTab: 'controls', controlsSubTab: 'macros' });
        else if (tab === 'buttons') set({ settingsTab: 'controls', controlsSubTab: 'buttons' });
        else set({ settingsTab: tab });
    },
    setControlsSubTab: (controlsSubTab) => set({ controlsSubTab }),
    addDiagnosticLog: (msg) => set((state) => ({ 
        diagnosticLogs: [msg, ...state.diagnosticLogs].slice(0, 50) 
    })),
    setShowReplayHud: (show) => set({ showReplayHud: show }),
    setKeywordEditState: (state) => set({ keywordEditState: state }),
    setKeywordFailureBanner: (state) => set({ keywordFailureBanner: state }),
    setSelectedObjectIds: (updater) => set((state) => ({ 
        selectedObjectIds: typeof updater === 'function' ? updater(state.selectedObjectIds) : updater 
    })),
    toggleObjectSelection: (info) => set((state) => {
        if (getInlineCategoryAxes(info.category).isObject) {
            const location = (item: SelectedTargetInfo) => item.parentNoun
                ? `${item.category === 'cat-mount-object' ? 'mount' : 'container'}:${item.parentNoun.trim().toLowerCase()}`
                : getInlineCategoryAxes(item.category).location;
            const compatible = state.selectedObjects.filter(item => location(item) === location(info)).map(item => ({...item, selectAll: false}));
            const selectedObjects = compatible.some(item => item.id === info.id)
                ? compatible.filter(item => item.id !== info.id) : [...compatible, info];
            return { selectedObjects, selectedObjectIds: new Set(selectedObjects.map(item => item.id)), selectedTarget: selectedObjects[selectedObjects.length - 1] || null };
        }
        const isSame = state.selectedTarget?.id === info.id;
        if (isSame) {
            return { selectedObjectIds: new Set(), selectedTarget: null, selectedObjects: [] };
        }
        return {
            selectedObjectIds: new Set<string>([info.id]),
            selectedTarget: info,
            selectedObjects: [],
        };
    }),
    clearObjectSelection: () => set({ selectedObjectIds: new Set(), selectedTarget: null, selectedObjects: [] }),
    setObjectDragState: (state) => set({ objectDragState: state }),
    setManagerSelectedSet: (setId) => set({ managerSelectedSet: setId }),
    setIsSetManagerOpen: (open) => set({ setManagerOpen: open }),

    setUI: (updater) => set((state) => {
        const nextState = typeof updater === 'function' ? updater(state) : (updater as any);
        const isMob = typeof window !== 'undefined' && (window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));
        if (isMob && nextState.drawer && nextState.drawer !== 'none' && nextState.drawer !== 'account') {
            return {
                ...nextState,
                drawer: 'none',
                mapExpanded: true
            };
        }
        return nextState;
    }),

    closeAllPanels: () => set({
        drawer: 'none',
        isSettingsOpen: false,
        isLibraryOpen: false,
        isButtonsOpen: false,
        isShaperOpen: false,
        isShaperAccessOpen: false,
        setManagerOpen: false
    })
}), {
    name: 'mume-quick-buttons', storage: safeJsonStorage,
    partialize: state => ({ quickButtons: state.quickButtons })
}));

export const getUI = () => useUIStore.getState();
