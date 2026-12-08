// @vitest-environment jsdom
/** @file useHiddenPresencePrediction.test.tsx - Hidden presence warning prediction. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useHiddenPresencePrediction } from './useHiddenPresencePrediction';
import { useMessageStore } from '../stores/useMessageStore';
import { buildSuggestedTerminalTiles } from '../utils/mobileTerminalSuggested';
import { MOBILE_TERMINAL_ALL_FAMILIES, createMobileTerminalTileButton } from '../utils/mobileTerminalDeck';

// --- Presence and reveal ---
afterEach(() => { cleanup(); vi.useRealTimers(); useMessageStore.setState({user:[]}); });
it('suggests reveal after a warning until the player reveals', () => {
    vi.useFakeTimers();
    const message = {id:'1', type:'game' as const, html:'', textRaw:'You feel a hidden presence.', timestamp:Date.now()};
    useMessageStore.setState({user:[message]});
    const {result} = renderHook(() => useHiddenPresencePrediction());
    expect(result.current).toBe(true);
    act(() => useMessageStore.setState({user:[message, {id:'2', type:'user', html:'', textRaw:'reveal q', timestamp:Date.now()}]}));
    expect(result.current).toBe(false);
});
it('creates a Reveal prediction that sends reveal q', () => {
    const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'room')!;
    const tile = {...spec, commands:[], button:createMobileTerminalTileButton(spec, [])};
    const suggestions = buildSuggestedTerminalTiles({tiles:[tile], entries:[], inCombat:false, atShop:false, atPractice:false, groupCount:0, hiddenPresence:true});
    expect(suggestions.find(entry => entry.suggestedKey === 'sug-reveal')?.suggestedCommand.command).toBe('reveal q');
});
