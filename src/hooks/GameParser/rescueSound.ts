/** @file rescueSound.ts — Route observed rescue messages to the active audio stream. */

// --- Logic Section ---
export function playRescueMessageSound(
    text: string,
    isSnoop: boolean,
    isSpectateMode: boolean,
    playEffect: (name: string) => void,
    playSpectateEffect?: (name: string) => void,
): void {
    if (!/^(?:Banzai!\s+To the rescue\b|You (?:rescue\b|are rescued by\b|heroically rescue\b))/i.test(text.trim())) return;
    if (isSnoop) {
        if (isSpectateMode) playSpectateEffect?.('rescue');
    } else playEffect('rescue');
}
