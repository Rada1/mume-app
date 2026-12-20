/**
 * @file useStatParser.ts
 * @description Extracts character statistics, gold, and score details from game output.
 */

import { useCallback, useRef } from 'react';
import { GameStats, CharacterInfo } from '../../types';
import { useVitalsStore } from '../../stores/useVitalsStore';
import type { VitalsState } from '../../stores/slices/vitalsSlice';
import { usePanelDataStore } from '../../stores/usePanelDataStore';
import { useUIStore } from '../../stores/useUIStore';
import { parseCitizenshipAgeWarFameInfo } from '../../utils/characterInfoUtils';
import { consumeCharacterInfoRefreshLine, parseWarFameLine } from '../../utils/characterInfoRefreshTracker';
import { parseCharacterAttributes, toCharacterAttributeValues } from '../../utils/characterAttributeUtils';

export interface StatParserDeps {
    setMood: (val: string) => void;
    setStats: (val: GameStats | ((prev: GameStats) => GameStats)) => void;
    setSpectateStats?: VitalsState['setStats'];
    setCharacterInfo: (val: Partial<CharacterInfo> | ((prev: CharacterInfo) => CharacterInfo)) => void;
    inCombatRef: React.RefObject<boolean>;
    executeCommandRef: React.RefObject<(cmd: string, ...args: any[]) => void>;
    capture: import('../../types/capture').CaptureController;
}

export function useStatParser(deps: StatParserDeps) {
    const affectSections = useRef<Record<'player' | 'target', string[] | null>>({ player: null, target: null });

    const {
        setMood,
        setStats,
        setSpectateStats,
        setCharacterInfo,
        inCombatRef,
        executeCommandRef,
        capture
    } = deps;

    const parseGlobalStatus = useCallback((content: string, contentLower: string, allowTrackedRefresh = true, isSnoop = false) => {
        // --- Stat snapshots can arrive in one burst, interleaved with snooped output. ---
        const contentTrimmed = content.trim();
        const scope = isSnoop ? 'target' : 'player';
        const header = /^affected by:?$/i.test(contentTrimmed);
        const section = affectSections.current[scope];
        if (header || section) {
            const match = contentTrimmed.match(/^-\s+(.+)$/);
            if (header || match) {
                const label = match?.[1].replace(/\s*\(\d+\)$/, '').trim();
                const affectedBy = affectSections.current[scope] = header ? [] : [...(section ?? []), label!];
                if (isSnoop) {
                    setSpectateStats?.(prev => ({ characterInfo: { ...prev.characterInfo, affectedBy } }));
                } else setCharacterInfo({ affectedBy });
                return !header;
            }
            affectSections.current[scope] = null;
        }
        const attributeValues = toCharacterAttributeValues(parseCharacterAttributes([content]));
        const refreshedCharacterInfo = allowTrackedRefresh ? consumeCharacterInfoRefreshLine(content) : null;
        if (refreshedCharacterInfo) {
            if (refreshedCharacterInfo.gold !== undefined) {
                useUIStore.getState().setShopBalance(`${refreshedCharacterInfo.gold} gold`);
                if (usePanelDataStore.getState().isActive('gold')) usePanelDataStore.getState().complete('gold');
            }
            if (refreshedCharacterInfo.wimpy !== undefined) {
                setStats(prev => ({ ...prev, wimpy: refreshedCharacterInfo.wimpy }));
            }
            setCharacterInfo(prev => ({
                ...prev,
                ...refreshedCharacterInfo,
                ...(Object.keys(attributeValues).length > 0 && {
                    stats: { ...prev.stats, ...attributeValues }
                }),
                ...(refreshedCharacterInfo.warFame !== undefined && {
                    warPoints: refreshedCharacterInfo.warFame
                })
            }));
            return true;
        }

        if (Object.keys(attributeValues).length > 0) {
            setCharacterInfo(prev => ({ ...prev, stats: { ...prev.stats, ...attributeValues } }));
        }

        const warFame = parseWarFameLine(content);
        if (warFame !== null) {
            setCharacterInfo(prev => ({ ...prev, warFame, warPoints: warFame }));
            return true;
        }

        // --- Stat can put Gold/Lauren on the Needed line or on its own line. ---
        // Lauren is the elven name for a gold coin, so both labels represent gold.
        const goldMatch = contentTrimmed.match(/^(?:Needed:\s+[\d,]+\s+xp\b.*?\s+)?(?:Gold|Lauren):\s*(\d+(?:,\d{3})*)(?=\.|\s|$)/i);
        if (goldMatch) {
            const gold = Number(goldMatch[1].replace(/,/g, ''));
            if (isSnoop) {
                setSpectateStats?.(prev => ({ characterInfo: { ...prev.characterInfo, gold } }));
            } else {
                setCharacterInfo({ gold });
                useUIStore.getState().setShopBalance(`${gold} gold`);
            }
            return true;
        }
        if (/^needed:/i.test(contentTrimmed)) return true;

        // --- LEVEL COMMAND PARSER ---
        const levelMatch = content.match(/^Level\s+(\d+)\s+([\d,]+)\s+exp,\s+([\d,]+)\s+tp/i);
        if (levelMatch) {
            const lvl = parseInt(levelMatch[1], 10);
            const expVal = parseInt(levelMatch[2].replace(/,/g, ''), 10);
            const tpVal = parseInt(levelMatch[3].replace(/,/g, ''), 10);
            
            const charName = useVitalsStore.getState().characterInfo.name;
            if (charName) {
                const storageKey = `mume_level_bounds_${charName}`;
                let bounds: { xpMin: Record<number, number>; tpMin: Record<number, number> } = {
                    xpMin: { 1: 0, 2: 1000, 3: 3000, 4: 7000, 5: 14500 },
                    tpMin: { 1: 0, 2: 100, 3: 300, 4: 600, 5: 1000 }
                };
                try {
                    const saved = localStorage.getItem(storageKey);
                    if (saved) {
                        const parsed = JSON.parse(saved);
                        bounds.xpMin = { ...bounds.xpMin, ...parsed.xpMin };
                        bounds.tpMin = { ...bounds.tpMin, ...parsed.tpMin };
                    }
                } catch (e) {}
                
                bounds.xpMin[lvl] = expVal;
                bounds.tpMin[lvl] = tpVal;
                
                try {
                    localStorage.setItem(storageKey, JSON.stringify(bounds));
                } catch (e) {}
            }
            return true;
        }

        if (contentLower.startsWith('your ob ') || contentLower.startsWith('your mood ') || contentLower.startsWith('your armor ') || contentLower.startsWith('your armour ') || /\b(ob|db|pb|mood|armor|armour|arm|wimpy)\b/i.test(contentLower)) {
            const obMatch = content.match(/\bOb\s*(?:=|:|is)?\s*(-?\d+)(?:%)?/i);
            const dbMatch = content.match(/\bDb\s*(?:=|:|is)?\s*(-?\d+)(?:%)?/i);
            const pbMatch = content.match(/\bPb\s*(?:=|:|is)?\s*(-?\d+)(?:%)?/i);
            const armorMatch = content.match(/\b(?:Armo?ur|Armor|Arm)\s*(?:=|:|is)?\s*(-?\d+)(?:%)?/i);
            const moodMatch = content.match(/your mood is (?:now )?(\w+)/i);
            const moodCompactMatch = content.match(/\bMood\s*:\s*(\w+)/i);
            const wimpyMatch = content.match(/Wimpy(?:\s*(?:is\s*)?set\s*to)?\s*:?\s*(\d+|off|brave)/i);
            const wVal = wimpyMatch ? (/^(?:off|brave)$/i.test(wimpyMatch[1]) ? 0 : parseInt(wimpyMatch[1], 10)) : undefined;

            if (obMatch || dbMatch || pbMatch || armorMatch || moodMatch || moodCompactMatch || wVal !== undefined) {
                const ratings = {
                    ...(obMatch && { ob: parseInt(obMatch[1], 10) }),
                    ...(dbMatch && { db: parseInt(dbMatch[1], 10) }),
                    ...(pbMatch && { pb: parseInt(pbMatch[1], 10) }),
                    ...(armorMatch && { armour: parseInt(armorMatch[1], 10) }),
                    ...(wVal !== undefined && { wimpy: wVal }),
                };
                if (isSnoop) {
                    if (Object.keys(ratings).length) setSpectateStats?.(() => ratings);
                    return true;
                }

                const moodValue = moodMatch ? moodMatch[1] : (moodCompactMatch ? moodCompactMatch[1] : null);
                if (moodValue) {
                    setMood(moodValue.toLowerCase());
                    const isMoodChange = /your mood is now/i.test(content);
                    if (isMoodChange && inCombatRef.current && executeCommandRef.current) {
                        setTimeout(() => (executeCommandRef.current as any)?.('stat', true, true, true, true), 100);
                    }
                }

                setStats(prev => ({
                    ...prev,
                    ...ratings,
                }));
                return true;
            }
        }

        // Compact `info %c %a %K`: citizenship count, age, and war fame.
        // The same values may also arrive as named GMCP fields.
        const compactCharacterInfo = parseCitizenshipAgeWarFameInfo(content);
        if (compactCharacterInfo) {
            setCharacterInfo(prev => ({
                ...prev,
                ...compactCharacterInfo,
                warPoints: compactCharacterInfo.warFame
            }));
            return true;
        }

        // Score text and arbitrary numeric output must never alter the panel total.

        return false;
    }, [setMood, setStats, setSpectateStats, setCharacterInfo, inCombatRef, executeCommandRef]);

    const parseCompactCombatInfo = useCallback((content: string, isSnoop = false) => {
        const trimmed = content.trim();
        // `info %O %D %k %A` may include percent signs and negative modifiers.
        // Accept both its bare compact form and its formatted variant.
        const match = trimmed.match(/^(-?\d+)%?\s+(-?\d+)%?\s+(-?\d+)%?\s+(-?\d+)%?(?:\s+(-?\d+)%?)?$/);
        if (!match) return false;

        const ratings = {
            ob: parseInt(match[1], 10),
            db: parseInt(match[2], 10),
            pb: parseInt(match[3], 10),
            armour: parseInt(match[4], 10),
            ...(match[5] !== undefined && { wimpy: parseInt(match[5], 10) }),
        };
        if (isSnoop) setSpectateStats?.(() => ratings);
        else setStats(prev => ({ ...prev, ...ratings }));
        return true;
    }, [setStats, setSpectateStats]);

    const parseDetailedScore = useCallback((textOnly: string, _lower: string) => {
        const verboseRegex = /(\d+)[\/\(](\d+)[\)]?\s+hits(?:,?\s+(\d+)[\/\(](\d+)[\)]?\s+mana)?,?\s+and\s+(\d+)[\/\(](\d+)[\)]?\s+moves/i;
        const match = textOnly.match(verboseRegex);
        
        if (match) {
            const hp = parseInt(match[1]);
            const maxHp = parseInt(match[2]);
            const hasMana = match[3] !== undefined;
            const mana = hasMana ? parseInt(match[3]) : undefined;
            const maxMana = hasMana ? parseInt(match[4]) : undefined;
            const move = parseInt(match[5]);
            const maxMove = parseInt(match[6]);

            setStats(prev => ({
                ...prev,
                hp,
                maxHp,
                mana: mana ?? 0,
                maxMana: maxMana ?? 0,
                move,
                maxMove
            }));
            return true;
        }
        return false;
    }, [setStats]);

    return { parseGlobalStatus, parseDetailedScore, parseCompactCombatInfo };
}
