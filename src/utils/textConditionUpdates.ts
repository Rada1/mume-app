/** @file textConditionUpdates.ts - Recognize explicit player condition messages. */

// --- Observed condition changes ---
export type TextCondition = 'hungry' | 'thirsty' | 'wound';
export const getTextConditionUpdate = (text: string): { name: TextCondition; active: boolean } | null => {
 const line = text.trim();
 if (/^you are hungry[.!]$/i.test(line)) return {name:'hungry', active:true};
 if (/^you are thirsty[.!]$/i.test(line)) return {name:'thirsty', active:true};
 if (/^you (?:are full|feel full|feel satisfied|feel less hungry|don't feel hungry any ?more|are not hungry|are no longer hungry)[.!]$/i.test(line)) return {name:'hungry', active:false};
 if (/^(?:you (?:feel less thirsty|feel bloated|don't feel thirsty any ?more|are not thirsty|are no longer thirsty)|your thirst is quenched)[.!]$/i.test(line)) return {name:'thirsty', active:false};
 if (/^you bleed from (?:your )?open wounds?[.!]$/i.test(line)) return {name:'wound', active:true};
 if (/^you (?:stop bleeding|are no longer bleeding)[.!]$/i.test(line)) return {name:'wound', active:false};
 return null;
};
