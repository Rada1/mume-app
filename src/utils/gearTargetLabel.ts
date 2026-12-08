/** @file gearTargetLabel.ts - Removes condition annotations from gear target labels. */

// --- Display labels ---
export const gearTargetLabel = (label: string): string => label
    .replace(/\s*;\s*it\s+glows\b[^;]*/gi, '')
    .replace(/\s*\((?:well-maintained|satisfactory|used|worn(?: out)?|neglected|marred|unavailing|deteriorating|flawless|damaged|broken|ruined|battered|poor|good|excellent|pristine|mint|new|old|scratched|dented|frayed|tattered)(?:\s*,\s*[^()]*)?\)/gi, '')
    .replace(/\s{2,}/g, ' ').trim();
