/** @file mobileTileTargetToken.ts - Preserve command selectors for mobile tile targets. */
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

// --- Target selection ---
export const getMobileTileTargetToken = (target: CommandActionTargetEntry): string => {
    const context = target.context.trim();
    if (target.category === 'cat-exit' && /^exit\s+/i.test(context)) return context;
    const keyword = target.keyword.trim();
    const ordinal = context.match(/^(\d+)\./)?.[1];
    const selector = keyword || context;
    const token = ordinal && !/^\d+\./.test(selector) ? `${ordinal}.${selector}` : selector;
    return target.parentNoun ? `${token} ${target.parentNoun}` : token;
};
