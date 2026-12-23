/** @file useEnemyEncounterMusic.ts — Plays resumable encounter music for visible enemy players. */
import { useEffect, useMemo, useState } from 'react';
import type { GmcpOccupant } from '../types';
import { EnemyEncounterMusic } from '../services/audio/EnemyEncounterMusic';
import { audioManager } from '../services/audio/AudioManager';
import { useSettingsStore } from '../stores/useSettingsStore';

// --- Logic Section ---
export function isEnemyPlayer(occupant: GmcpOccupant): boolean {
    return occupant.type?.trim().toLowerCase() === 'enemy' && occupant.pc !== false && occupant.pc !== 0;
}

export function useEnemyEncounterMusic(chars: Record<number, GmcpOccupant>, enabled: boolean) {
    const [player] = useState(() => new EnemyEncounterMusic(undefined, playing => audioManager.setEnemyMusicPlaying(playing)));
    const [pageActive, setPageActive] = useState(() => document.visibilityState === 'visible' && document.hasFocus());
    const settingsEnabled = useSettingsStore(s => s.pvpMusicEnabled && s.isSoundEnabled && !s.isClassicMode);
    const volume = useSettingsStore(s => s.masterVolume * s.musicVolume * s.pvpMusicVolume);
    const present = useMemo(() => Object.values(chars).some(isEnemyPlayer), [chars]);

    useEffect(() => { player.setVolume(volume); }, [player, volume]);
    useEffect(() => { player.setPresence(present, enabled && settingsEnabled && pageActive); }, [player, present, enabled, settingsEnabled, pageActive]);
    useEffect(() => {
        const update = () => setPageActive(document.visibilityState === 'visible' && document.hasFocus());
        document.addEventListener('visibilitychange', update);
        window.addEventListener('focus', update);
        window.addEventListener('blur', update);
        return () => { document.removeEventListener('visibilitychange', update); window.removeEventListener('focus', update); window.removeEventListener('blur', update); };
    }, []);
    useEffect(() => () => player.dispose(), [player]);
}
