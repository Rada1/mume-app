/** @file CommandTreePracticeTargets.tsx - Left-hand skill targets for Practice Skills. */
import React from 'react';
import type {useCommandTreeController} from '../../hooks/useCommandTreeController';
import {useCommandTreePracticeTargets} from '../../hooks/useCommandTreePracticeTargets';
import {CommandPracticeTargets} from './CommandPracticeTargets';
import {CommandPracticeActions} from './CommandPracticeActions';
import {CommandTreeCollapsibleSection} from './CommandTreeCollapsibleSection';
import {CommandTreeTargetHeader} from './CommandTreeTargetHeader';
import {useSettingsStore} from '../../stores/useSettingsStore';
// --- Render Section ---
export const CommandTreePracticeTargets=({controller}:{controller:ReturnType<typeof useCommandTreeController>})=>{
 const isRetro=useSettingsStore(s=>s.isRetroMode&&s.theme==='dark'&&!s.isClassicMode);
 const practice=useCommandTreePracticeTargets(controller);
 const statusLabel=!practice.guild.hasGuildmaster?'Known skills':practice.guild.available?`${practice.guild.sessionsLeft} sessions left`:'Checking…';
 return <section className={`command-tree-branch terminal-inline-popover${isRetro?' is-retro-practice':''}`} aria-label="Practice skill targets">
  {isRetro?<header className="retro-practice-header">
   <div><strong>Practice</strong><span className="retro-practice-sessions">{statusLabel}</span></div>
   <button type="button" className="retro-practice-close" aria-label="Close practice panel" onClick={()=>controller.closePanel?.()}>×</button>
  </header>:<CommandTreeTargetHeader/>}
  <CommandTreeCollapsibleSection label="Practice Skills" ariaLabel="Practice skill targets">
  <CommandPracticeTargets practice={practice} embedded/>
  <CommandPracticeActions practice={practice} isHelpMode={controller.isHelpMode} onRequestHelp={controller.executeHelp}/>
  </CommandTreeCollapsibleSection>
 </section>;
};
