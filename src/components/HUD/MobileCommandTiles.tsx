/** @file MobileCommandTiles.tsx — Fixed swipe tiles with modern command-panel targeting. */
import { useSettingsStore } from '../../stores/useSettingsStore';
import { AsciiFrame } from '../AsciiFrame';
import React from 'react';
import type { CustomButton } from '../../types';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useMobileCommandTiles } from '../../hooks/useMobileCommandTiles';
import { useMobileTileGestures } from '../../hooks/useMobileTileGestures';
import { getCommandTextColor, isOffensiveCombatCommand } from '../../utils/swipeCommandColors';
import { isMobileCommandTargetless, MOBILE_TILE_DIRECTIONS } from '../../utils/mobileCommandTiles';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { getTutorialCommandFamily, matchesTutorialCommand } from '../../utils/tutorialHintCommands';
import { getCommandTreeBasePreview } from '../../utils/commandTreePreview';
import { getSkillPresentation } from '../../utils/skillPresentation';
import { MobileTileCommandPicker } from './MobileTileCommandPicker';
import { MobileCommandLabel } from './MobileCommandLabel';
import { DesktopCommandCategoryIcon } from './DesktopCommandCategoryIcon';
import './MobileCommandTiles.css';

// --- Stable grid and local command chooser ---
export const MobileCommandTiles = ({controller,tree,onTargetCommand,commandSent,heldSocialRelease,onArrangeChange,closeRequest}: {
 controller:ReturnType<typeof useCommandTreeController>; tree:ReturnType<typeof useCommandTree>;
 onTargetCommand:(button:CustomButton | null) => void;
 commandSent:React.MutableRefObject<boolean>;
 heldSocialRelease:React.MutableRefObject<(() => void) | null>;
 onArrangeChange:(arranging:boolean) => void;
 closeRequest:number;
}) => {
 const model = useMobileCommandTiles(controller,tree);
 const tutorialCommand = useTutorialHintCommand();
 const tutorialFamily = controller.isHelpMode || tutorialCommand?.startsWith('open ') ? undefined : getTutorialCommandFamily(tutorialCommand);
 const gesture = useMobileTileGestures(model.tiles,button => {
  model.previewCommand(button);onTargetCommand(button);
 },model.execute,controller.game.triggerHaptic,commandSent,heldSocialRelease,tutorialFamily,model.rememberAction);
 const previousTutorialCommand = React.useRef(tutorialCommand);
 React.useEffect(() => {
  const previous = previousTutorialCommand.current;
  previousTutorialCommand.current = tutorialCommand;
  if (previous && previous !== tutorialCommand && gesture.activeTile?.id === getTutorialCommandFamily(previous)) gesture.close();
 }, [tutorialCommand, gesture.activeTile?.id, gesture.close]);
 const lastCloseRequest = React.useRef(closeRequest);
 const [showGestureHint, setShowGestureHint] = React.useState(() => {
  try { return localStorage.getItem('mume-mobile-orb-hint-dismissed') !== '1'; } catch { return false; }
 });
 React.useEffect(() => {
  if (!showGestureHint || (!gesture.activeTile && !gesture.swipeFeedback)) return;
  setShowGestureHint(false);
  try { localStorage.setItem('mume-mobile-orb-hint-dismissed', '1'); } catch { /* ignore storage errors */ }
 }, [showGestureHint, gesture.activeTile, gesture.swipeFeedback]);
 React.useEffect(() => {
  if (lastCloseRequest.current !== closeRequest) {lastCloseRequest.current=closeRequest;gesture.close();}
 }, [closeRequest]);
 React.useLayoutEffect(() => {onArrangeChange(gesture.arranging);return () => onArrangeChange(false);},[gesture.arranging,onArrangeChange]);
 const retro = useSettingsStore(state => state.isRetroMode);
 return <section className="command-tree-branch terminal-inline-popover command-tree-main-branch mobile-command-tiles-branch" aria-label="Mobile commands">
  {retro && <AsciiFrame title="COMMANDS" />}
  <div className="mobile-command-tiles" role="group" aria-label="Command families. Tap to execute, swipe for alternatives, hold for commands and targets.">
   {model.tiles.map(tile => {
    const feedback = gesture.swipeFeedback?.tileId === tile.id ? gesture.swipeFeedback : null;
    const primary = feedback?.button || tile.commands.find(command => command.command === tile.button.command);
    const usesTargetChip = Boolean(primary && model.usesTargetChip(primary));
    const label = (primary?.label || (tile.button.command ? getSkillPresentation(tile.button.command,'').label : 'Unavailable')).replace(/%n/g,'').trim();
    const actionColor = getCommandTextColor(primary?.command || tile.button.command,primary?.setId || tile.button.setId);
    const combatReady = Boolean(controller.game.inCombat && tile.commands.length && isOffensiveCombatCommand(primary?.command || tile.button.command, primary?.setId || tile.button.setId));
    const swipeDots = tile.commands.length ? MOBILE_TILE_DIRECTIONS.flatMap(dir => {
     const cmd = tile.button.swipeCommands?.[dir];
     const match = cmd ? tile.commands.find(entry => entry.command === cmd) : undefined;
     if (!match) return [];
     const color = getCommandTextColor(match.command, match.setId);
     return [{ dir, color, offensive: Boolean(controller.game.inCombat && isOffensiveCombatCommand(match.command, match.setId)) }];
    }) : [];
    return <div key={tile.id} className={`mobile-command-tile-cell family-${tile.id}${tile.commands.length ? '' : ' is-unavailable'}`}
     data-combat-ready={combatReady || undefined}
     style={actionColor ? ({'--command-action-color':actionColor} as React.CSSProperties) : undefined}>
     <button type="button" className={`mobile-command-tile${feedback ? ' is-swipe-feedback' : ''}`} {...gesture.handlers(tile)}
      data-tutorial-highlight={!gesture.arranging && tutorialFamily === tile.id && gesture.activeTile?.id !== tile.id || undefined}
      aria-label={tutorialFamily === tile.id ? `Browse ${tile.label} commands for the tutorial` : `${tile.label}: ${label}${usesTargetChip ? ', uses current target' : ''}. Swipe for alternatives; hold for commands and targets.`}>
      <span className="mobile-command-tile-label">
       {swipeDots.length > 0 && <span className="mobile-orb-swipe-dots" aria-hidden="true">
        {swipeDots.map(dot => <i key={dot.dir} className="mobile-orb-swipe-dot" data-dir={dot.dir}
         data-combat-ready={dot.offensive || undefined} data-swiped={feedback?.direction === dot.dir || undefined}
         style={dot.color ? ({'--dot-color': dot.color} as React.CSSProperties) : undefined}/>)}
       </span>}
       <DesktopCommandCategoryIcon categoryId={tile.id}/><small>{tile.label}</small>
       <strong style={{color:actionColor}}><MobileCommandLabel label={label} usesTargetChip={usesTargetChip}/></strong></span>
      {feedback && <span className="mobile-command-swipe-edge" data-direction={feedback.direction} aria-hidden="true"/>}
     </button>
    </div>;
   })}
  </div>
  {showGestureHint && !gesture.activeTile && <p className="mobile-orb-gesture-hint" aria-hidden="true">Tap · Swipe · Hold</p>}
  {gesture.activeTile && <MobileTileCommandPicker tile={gesture.activeTile} selected={gesture.selected}
   onCancel={gesture.cancel} cancelHovered={gesture.cancelHovered} arrangeHovered={gesture.arrangeHovered} scrollRef={gesture.scrollRef}
   tutorialCommand={gesture.activeTile.id === tutorialFamily ? tutorialCommand : null}
   onSelect={(button,event) => {
    if (gesture.activeTile?.id === tutorialFamily && (isMobileCommandTargetless(button) || tutorialCommand === 'look')
      && matchesTutorialCommand(getCommandTreeBasePreview(button.command),tutorialCommand)) {
     model.rememberAction(gesture.activeTile.id,button);
     model.execute(button,event);gesture.close();return;
    }
    gesture.select(gesture.activeTile!,button);
   }}
   usesTargetChip={model.usesTargetChip}
   arranging={gesture.arranging} onArrange={gesture.beginArrange} onDone={gesture.close}
   onAssign={(button,slot) => model.assignCommand(gesture.activeTile!.id,button,slot)}/>}
 </section>;
};
