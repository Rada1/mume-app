/**
 * @file useAtmosphereParser.ts
 * @description Extracts weather, lighting, door sounds, and player posture from game text.
 */

import { useCallback } from 'react';
import { detectDoorSoundAction, isKnockAtEntrance } from './doorSoundAction';

export interface AtmosphereParserDeps {
    setWeather: (w: string | null) => void;
    setIsFoggy: (f: boolean) => void;
    setLightningEnabled: (l: boolean) => void;
    setSpectateWeather?: (w: string | null) => void;
    setSpectateIsFoggy?: (f: boolean) => void;
    setSpectateLightningEnabled?: (l: boolean) => void;
    triggerHaptic?: (ms: number) => void;
    playDoorSound?: (isOpen: boolean) => void;
    playRideSound?: () => void;
    playStopRidingSound?: () => void;
    playEffect?: (name: string, options?: { pitch?: number; skipJitter?: boolean }) => void;
    setPlayerPosition: (pos: string) => void;
    setSpectatePosition?: (pos: string) => void;
    setIsRiding?: (val: boolean) => void;
    refreshCombatStats?: () => void;
    isSpectateMode?: boolean;
}

export function useAtmosphereParser(deps: AtmosphereParserDeps) {
    const {
        setIsFoggy, setLightningEnabled,
        setSpectateIsFoggy, setSpectateLightningEnabled,
        triggerHaptic, playDoorSound, playRideSound, playStopRidingSound, playEffect, setIsRiding, setPlayerPosition
    } = deps;

    const parseAtmosphere = useCallback((lower: string, isSnoop: boolean = false) => {
        // --- Logic Selection ---
        const fogSetter = (isSnoop && setSpectateIsFoggy) ? setSpectateIsFoggy : setIsFoggy;
        const lightningSetter = (isSnoop && setSpectateLightningEnabled) ? setSpectateLightningEnabled : setLightningEnabled;

        // --- Fog ---
        // Weather visuals are driven by GMCP only; text weather lines are log text.
        if (lower.includes('thick fog rolls in')) {
            fogSetter(true);
        } else if (lower.includes('fog lifts')) {
            fogSetter(false);
        }

        // --- Lightning ---
        if (lower.includes('white flash illuminates the area')) {
            lightningSetter(true);
            triggerHaptic?.(100);
            // Lightning is usually a transient flash
            setTimeout(() => lightningSetter(false), 500);
        }

        // MUME reports mount changes as text even when Char.Ride does not arrive.
        if (!isSnoop && (/^you pick up .+['’]s reins and start riding (?:him|her|it)\.$/.test(lower)
            || /^you find and remount .+, and begin to ride again\.$/.test(lower))) {
            setIsRiding?.(true);
            setPlayerPosition('riding');
            playRideSound?.();
        } else if (!isSnoop && /^you stop riding\b.*\.$/.test(lower)) {
            setIsRiding?.(false);
            setPlayerPosition('standing');
            playStopRidingSound?.();
        } else if (!isSnoop && /^zblam! .+ doesn['’]t want you riding (?:him|her|it) anymore\.$/.test(lower)) {
            setIsRiding?.(false);
            playStopRidingSound?.();
        }

        // --- Environmental Sounds ---
        const doorAction = detectDoorSoundAction(lower);
        if (isKnockAtEntrance(lower)) {
            playEffect?.('knock');
        } else if (doorAction !== null) {
            playDoorSound?.(doorAction);
        } else if (lower.includes('clank of a door')) {
            playDoorSound?.(true); // Generic clank implies something opened/closed
        }

    }, [setIsFoggy, setLightningEnabled, triggerHaptic, playDoorSound, playRideSound, playStopRidingSound, playEffect, setIsRiding, setPlayerPosition]);

    return { parseAtmosphere };
}
