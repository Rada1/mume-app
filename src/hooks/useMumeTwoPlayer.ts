/** @file useMumeTwoPlayer.ts - Player condition and personal report requests. */
import { useGame } from '../context/GameContext';
import { useVitalsStore } from '../stores/useVitalsStore';
import { useUIStore } from '../stores/useUIStore';
import { useCharacterConditions } from './useCharacterConditions';
import { executeCommandPanelInput } from './executeCommandPanelInput';
import { useShallow } from 'zustand/react/shallow';

// --- Logic Section: Current player ---
export function useMumeTwoPlayer() {
    const game = useGame();
    const state = useVitalsStore(useShallow(s => ({
        name: s.characterInfo.name, affected: s.characterInfo.affectedBy, flags: s.conditions,
        effects: s.gmcpAffects, posture: s.isRiding ? 'riding' : s.position, mood: s.mood,
        hp: s.hpStatus && s.hpStatus !== 'None' ? s.hpStatus : s.maxHp > 0 ? s.hp + '/' + s.maxHp + ' HP' : '',
        mana: s.manaStatus || (s.maxMana > 0 ? s.mana + '/' + s.maxMana + ' mana' : ''),
        moves: s.moveStatus || (s.maxMove > 0 ? s.move + '/' + s.maxMove + ' moves' : ''),
        burden: s.characterInfo.burden || s.carrying,
    })));
    const conditions = useCharacterConditions([...(state.affected ?? []), ...state.effects], state.flags, [], undefined, Date.now());
    return { ...state, name: game.characterName || state.name, conditions };
}

// --- Logic Section: Personal reports in the selected You panel ---
export function usePersonalReport() {
    const game = useGame();
    const popover = useUIStore(s => s.popoverState);
    const request = (kind: 'info' | 'stat' | 'score') => {
        if (game.isSpectateMode || !popover?.sceneInlineTarget || popover.isCapturingPersonalAction) return;
        useUIStore.getState().setPopoverState({ ...popover, hasInspectionCard: true,
            isCapturingPersonalAction: true, personalActionKind: kind, capturedPersonalActionLines: undefined });
        executeCommandPanelInput(game, kind, false, false, false, false, { shouldFocus: false, fromUi: true });
    };
    return { request, pending: popover?.isCapturingPersonalAction, disabled: game.isSpectateMode };
}
