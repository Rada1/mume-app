import { useModeStore } from './useModeStore';
import { useStore } from 'zustand';
import { useVitalsStore, VitalsStore } from './useVitalsStore';
import { useSpectateVitalsStore } from './spectate/useSpectateVitalsStore';
import { useRoomStore, RoomStore } from './useRoomStore';
import { useSpectateRoomStore } from './spectate/useSpectateRoomStore';
import { useCombatStore, CombatStore } from './useCombatStore';
import { useSpectateCombatStore } from './spectate/useSpectateCombatStore';
import { useReplayVitalsStore } from './replay/useReplayVitalsStore';
import { useReplayRoomStore } from './replay/useReplayRoomStore';
import { useReplayCombatStore } from './replay/useReplayCombatStore';

/**
 * @file useActiveGameState.ts
 * 
 * Switchboard hooks that automatically return the correct store slice 
 * (Player or Spectated Target) based on useModeStore.isSpectating.
 */

// --- Narrow subscriptions for frequently rendered controls ---
function activeVitalsStore(state: ReturnType<typeof useModeStore.getState>) {
    if (state.mode === 'replay' || state.mode === 'scrubbing') return useReplayVitalsStore;
    return state.isSpectating && state.activeView === 'target' ? useSpectateVitalsStore : useVitalsStore;
}

export function useActiveVital<T>(select: (state: VitalsStore) => T): T {
    const store = useModeStore(activeVitalsStore);
    return useStore(store, select);
}

/**
 * Returns the currently active Vitals store state.
 * NOTE: Using this hook subscribes the component to ALL vitals changes in that store.
 * Prefer targeted hooks like useActiveTarget() or useActivePrompt().
 */
export const useActiveVitals = (): VitalsStore => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating);
    const activeView = useModeStore(state => state.activeView);
    
    // Always call all hooks to satisfy Rules of Hooks
    const mainStore = useVitalsStore();
    const spectateStore = useSpectateVitalsStore();
    const replayStore = useReplayVitalsStore();

    if (mode === 'replay' || mode === 'scrubbing') return replayStore;
    return (isSpectating && activeView === 'target' ? spectateStore : mainStore);
};
/**
 * Returns the currently active Vitals state (imperative getter).
 */
export const getActiveVitals = (): VitalsStore => {
    return activeVitalsStore(useModeStore.getState()).getState();
};

/**
 * Returns the active character name.
 */
export const useActiveCharacter = () => {
    const mode = useModeStore(state => state.mode);
    const viewingSpectateTarget = useModeStore(state => state.isSpectating && state.activeView === 'target');
    const playerName = useVitalsStore(state => state.characterInfo.name);
    const spectateName = useSpectateVitalsStore(state => state.characterInfo.name);
    const spectateTarget = useModeStore(state => state.spectateTarget);
    const replayName = useReplayVitalsStore(state => state.characterInfo.name);
    
    if (mode === 'replay' || mode === 'scrubbing') return replayName;
    return viewingSpectateTarget ? spectateTarget || spectateName : playerName;
};

/**
 * Returns the active character name (imperative getter).
 */
export const useActiveAtmosphere = () => {
    const mode = useModeStore(state => state.mode);
    const viewingSpectateTarget = useModeStore(state => state.isSpectating && state.activeView === 'target');
    const playerLighting = useVitalsStore(state => state.lighting);
    const playerWeather = useVitalsStore(state => state.weather);
    const spectateLighting = useSpectateVitalsStore(state => state.lighting);
    const spectateWeather = useSpectateVitalsStore(state => state.weather);
    const replayLighting = useReplayVitalsStore(state => state.lighting);
    const replayWeather = useReplayVitalsStore(state => state.weather);

    if (mode === 'replay' || mode === 'scrubbing') {
        return { lighting: replayLighting, weather: replayWeather };
    }
    return viewingSpectateTarget
        ? { lighting: spectateLighting, weather: spectateWeather }
        : { lighting: playerLighting, weather: playerWeather };
};

export const getActiveCharacter = () => {
    const modeState = useModeStore.getState();
    if (modeState.mode === 'replay' || modeState.mode === 'scrubbing') {
        return useReplayVitalsStore.getState().characterInfo.name;
    }
    return getActiveVitals().characterInfo.name;
};

/**
 * Returns the currently active Room store state.
 */
export const useActiveRoom = (): RoomStore => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating);
    const activeView = useModeStore(state => state.activeView);
    
    const mainStore = useRoomStore();
    const spectateStore = useSpectateRoomStore();
    const replayStore = useReplayRoomStore();

    if (mode === 'replay' || mode === 'scrubbing') return replayStore;
    return (isSpectating && activeView === 'target' ? spectateStore : mainStore);
};

/**
 * Returns the currently active Room state (imperative getter).
 */
export const getActiveRoom = (): RoomStore => {
    const modeState = useModeStore.getState();
    if (modeState.mode === 'replay' || modeState.mode === 'scrubbing') return useReplayRoomStore.getState();
    const isSpectating = modeState.isSpectating && modeState.activeView === 'target';
    return (isSpectating ? useSpectateRoomStore.getState() : useRoomStore.getState());
};

/**
 * Returns the currently active Combat store state.
 */
export const useActiveCombat = (): CombatStore => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating);
    const activeView = useModeStore(state => state.activeView);
    
    const mainStore = useCombatStore();
    const spectateStore = useSpectateCombatStore();
    const replayStore = useReplayCombatStore();

    if (mode === 'replay' || mode === 'scrubbing') return replayStore;
    return (isSpectating && activeView === 'target' ? spectateStore : mainStore);
};

/**
 * Returns the currently active Combat state (imperative getter).
 */
export const getActiveCombat = (): CombatStore => {
    const modeState = useModeStore.getState();
    if (modeState.mode === 'replay' || modeState.mode === 'scrubbing') return useReplayCombatStore.getState();
    const isSpectating = modeState.isSpectating && modeState.activeView === 'target';
    return (isSpectating ? useSpectateCombatStore.getState() : useCombatStore.getState());
};

/**
 * Returns the active target name.
 */
export const useActiveTarget = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');
    
    const mainTarget = useVitalsStore(state => state.target);
    const spectateTarget = useSpectateVitalsStore(state => state.target);
    const replayTarget = useReplayVitalsStore(state => state.target);

    if (mode === 'replay' || mode === 'scrubbing') return replayTarget;
    return isSpectating ? spectateTarget : mainTarget;
};

/**
 * Returns the active prompt.
 */
export const useActivePrompt = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');
    
    const mainPrompt = useVitalsStore(state => state.activePrompt);
    const spectatePrompt = useSpectateVitalsStore(state => state.activePrompt);
    const replayPrompt = useReplayVitalsStore(state => state.activePrompt);

    if (mode === 'replay' || mode === 'scrubbing') return replayPrompt;
    return isSpectating ? spectatePrompt : mainPrompt;
};

/**
 * Returns the active room name.
 */
export const useActiveRoomName = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');
    
    const mainName = useRoomStore(state => state.roomName);
    const spectateName = useSpectateRoomStore(state => state.roomName);
    const replayName = useReplayRoomStore(state => state.roomName);

    if (mode === 'replay' || mode === 'scrubbing') return replayName;
    return isSpectating ? spectateName : mainName;
};

/**
 * Returns the active room description.
 */
export const useActiveRoomDesc = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');
    
    const mainDesc = useRoomStore(state => state.roomDesc);
    const spectateDesc = useSpectateRoomStore(state => state.roomDesc);
    const replayDesc = useReplayRoomStore(state => state.roomDesc);

    if (mode === 'replay' || mode === 'scrubbing') return replayDesc;
    return isSpectating ? spectateDesc : mainDesc;
};

/**
 * Returns the active room occupants (players and NPCs).
 */
export const useActiveOccupants = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');
    
    const mainChars = useRoomStore(state => state.chars);
    const spectateChars = useSpectateRoomStore(state => state.chars);
    const replayChars = useReplayRoomStore(state => state.chars);

    const chars = mode === 'replay' || mode === 'scrubbing' ? replayChars : (isSpectating ? spectateChars : mainChars);

    return {
        players: Object.values(chars || {}).filter(c => c.type !== 'npc'),
        npcs: Object.values(chars || {}).filter(c => c.type === 'npc')
    };
};

/**
 * Returns the active combat opponent info.
 */
export const useActiveOpponent = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');
    
    const mainName = useCombatStore(state => state.opponentName);
    const mainStatus = useCombatStore(state => state.opponentHealthStatus);

    const spectateName = useSpectateCombatStore(state => state.opponentName);
    const spectateStatus = useSpectateCombatStore(state => state.opponentHealthStatus);

    const replayName = useReplayCombatStore(state => state.opponentName);
    const replayStatus = useReplayCombatStore(state => state.opponentHealthStatus);

    if (mode === 'replay' || mode === 'scrubbing') return { name: replayName, status: replayStatus };
    if (isSpectating) return { name: spectateName, status: spectateStatus };
    return { name: mainName, status: mainStatus };
};

/**
 * Returns the active room exits and rawExits.
 */
export const useActiveRoomExits = () => {
    const mode = useModeStore(state => state.mode);
    const isSpectating = useModeStore(state => state.isSpectating && state.activeView === 'target');

    const mainExits = useRoomStore(state => state.exits);
    const mainRawExits = useRoomStore(state => state.rawExits);

    const spectateExits = useSpectateRoomStore(state => state.exits);
    const spectateRawExits = useSpectateRoomStore(state => state.rawExits);

    const replayExits = useReplayRoomStore(state => state.exits);
    const replayRawExits = useReplayRoomStore(state => state.rawExits);

    if (mode === 'replay' || mode === 'scrubbing') {
        return { exits: replayExits, rawExits: replayRawExits };
    }
    if (isSpectating) {
        return { exits: spectateExits, rawExits: spectateRawExits };
    }
    return { exits: mainExits, rawExits: mainRawExits };
};
