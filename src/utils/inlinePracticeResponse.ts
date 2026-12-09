/** @file inlinePracticeResponse.ts - Hide only the training table for inline practice actions. */

// --- Response tracking ---
let pending = false;
let table = false;
let startedAt = 0;
export const beginInlinePracticeResponse = () => { pending = true; table = false; startedAt = Date.now(); };
export const isInlinePracticeResponse = () => pending && Date.now() - startedAt < 30000;
export const filterInlinePracticeResponse = (line: string, prompt: boolean): boolean => {
 if (!isInlinePracticeResponse()) { pending = false; table = false; return false; }
 if (prompt) { pending = false; table = false; return false; }
 const text = line.trim();
 if (/^you have\s+\d+\s+(?:practice\s+)?sessions?\b/i.test(text)
  || /^skill(?:\s*\/\s*spell)?\s+(?:sessions\s+)?knowledge\b/i.test(text)
  || /\bcan teach you\b/i.test(text)) table = true;
 if (!table) return false;
 return !text || /^[-=\s]+$/.test(text) || /^you have\s+\d+\s+(?:practice\s+)?sessions?\b/i.test(text)
  || /\bcan teach you\b/i.test(text) || /^skill(?:\s*\/\s*spell)?\s+(?:sessions\s+)?knowledge\b/i.test(text)
  || /\s{2,}(?:\d+\s*\/\s*\d+|(?:very\s+good|awful|bad|poor|average|fair|good|excellent|superb|\d+%))\s{2,}/i.test(line);
};
