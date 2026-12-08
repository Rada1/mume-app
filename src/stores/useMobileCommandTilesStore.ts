/** @file useMobileCommandTilesStore.ts — Character-scoped mobile tile bindings, separate from Pro mode buttons. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CustomButton } from '../types';

// --- Saved wheel bindings ---
export const useMobileCommandTilesStore = create<{
 characters: Record<string, CustomButton[]>;
 customized: Record<string, string[]>;
 socialDefaultUpdated: Record<string, boolean>;
 socialRecent: Record<string, string[]>;
 abilityDefaultsUpdated: Record<string, string[]>;
 lastActions: Record<string, Record<string, string>>;
 markAbilityDefaultsUpdated: (character: string, ids: string[]) => void;
 update: (character: string, action: CustomButton[] | ((buttons: CustomButton[]) => CustomButton[])) => void;
 arrange: (character: string, button: CustomButton) => void;
 markSocialDefaultUpdated: (character: string) => void;
 recordSocial: (character: string, command: string) => void;
 recordLastAction: (character: string, tileKey: string, command: string) => void;
 clearLastAction: (character: string, tileKey: string) => void;
}>()(persist(set => ({
 characters:{},customized:{},socialDefaultUpdated:{},socialRecent:{},abilityDefaultsUpdated:{},lastActions:{},
 markAbilityDefaultsUpdated:(character,ids) => set(state => ({abilityDefaultsUpdated:{...state.abilityDefaultsUpdated,[character]:[...new Set([...(state.abilityDefaultsUpdated?.[character] || []),...ids])]}})),
 update:(character,action) => set(state => ({characters:{...state.characters,
  [character]:typeof action === 'function' ? action(state.characters[character] || []) : action}})),
 arrange:(character,button) => set(state => ({
  characters:{...state.characters,[character]:[...(state.characters[character] || []).filter(entry => entry.id !== button.id),button]},
  customized:{...state.customized,[character]:[...new Set([...(state.customized[character] || []),button.id])]}
 })),
 markSocialDefaultUpdated:character => set(state => ({socialDefaultUpdated:{...state.socialDefaultUpdated,[character]:true}})),
 recordSocial:(character,command) => set(state => ({socialRecent:{...state.socialRecent,
  [character]:[command,...(state.socialRecent[character] || []).filter(entry => entry !== command)].slice(0,100)}})),
 recordLastAction:(character,tileKey,command) => set(state => {
  const prev = state.lastActions?.[character];
  if (prev?.[tileKey] === command) return state;
  return {lastActions:{...state.lastActions,[character]:{...prev,[tileKey]:command}}};
 }),
 clearLastAction:(character,tileKey) => set(state => {
  const prev = state.lastActions?.[character];
  if (!prev || !(tileKey in prev)) return state;
  const next = {...prev};
  delete next[tileKey];
  return {lastActions:{...state.lastActions,[character]:next}};
 })
}), {name:'mume-mobile-command-tiles-v1', storage: createJSONStorage(() => ({
 getItem: key => localStorage.getItem(key),
 setItem: (key, value) => {
  try { localStorage.setItem(key, value); }
  catch (error) { console.warn('[MobileCommandTiles] Could not save settings:', error); }
 },
 removeItem: key => { try { localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ } }
}))}));
