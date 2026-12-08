/** @file CommandTreeHeldDirectionActions.test.tsx — Door-specific held direction commands. */
// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CommandTreeHeldDirectionActions } from './CommandTreeHeldDirectionActions';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import { useHeldTargetFeedback } from '../../hooks/useHeldTargetFeedback';

afterEach(() => {
 cleanup();
 vi.useRealTimers();
 vi.unstubAllGlobals();
});
// --- Door action behavior ---
it('does not offer call or say open for a held direction', () => {
 const executeCommand = vi.fn();
 const controller = {game:{gameState:'playing',executeCommand,setCommandPreview:vi.fn()},entries:[
  {category:'cat-exit',keyword:'n',context:'exit n',hasDoor:true}
 ]} as unknown as ReturnType<typeof useCommandTreeController>;
 const tree = {grouped:[{}, {buttons:[{id:'call',label:'Call',command:'call'}]}],sectionFor:() => 'Doors',targetsFor:() => []} as unknown as ReturnType<typeof useCommandTree>;
 render(<CommandTreeHeldDirectionActions controller={controller} tree={tree} direction="n"/>);
 expect(screen.queryByRole('button',{name:'Say open'})).toBeNull();
 expect(screen.queryByRole('button',{name:'Call'})).toBeNull();
 expect(executeCommand).not.toHaveBeenCalled();
});

it('briefly highlights the tapped direction command after it runs', () => {
 vi.useFakeTimers();
 vi.stubGlobal('matchMedia', () => ({ matches: true }));
 const executeCommand = vi.fn();
 const haptic = vi.fn();
 const controller = {game:{gameState:'playing',executeCommand},entries:[]} as unknown as ReturnType<typeof useCommandTreeController>;
 const tree = {grouped:[{}, {buttons:[]}],targetsFor:() => []} as unknown as ReturnType<typeof useCommandTree>;
 function HeldDirectionMenu() {
  const feedback = useHeldTargetFeedback(haptic);
  return <div onClickCapture={feedback.recordClick}>
   <CommandTreeHeldDirectionActions controller={controller} tree={tree} direction="e" onCommandExecuted={() => feedback.sent(true)}/>
  </div>;
 }
 render(<HeldDirectionMenu/>);
 const look = screen.getByRole('button',{name:'Look'});
 const scout = screen.getByRole('button',{name:'Scout'});
 fireEvent.click(look);
 expect(executeCommand).toHaveBeenCalledExactlyOnceWith('look e');
 expect(look.classList.contains('mobile-target-command-sent')).toBe(true);
 expect(scout.classList.contains('mobile-target-command-sent')).toBe(false);
 expect(haptic).not.toHaveBeenCalled();

 act(() => { vi.advanceTimersByTime(200); });
 expect(look.classList.contains('mobile-target-command-sent')).toBe(false);
});
