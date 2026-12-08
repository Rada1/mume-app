/** @file CommandTreeAccessTargets.tsx — Doors and local containers grouped in the access submenu. */
import React from 'react';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useCommandTreeAccessTargets } from '../../hooks/useCommandTreeAccessTargets';
import { CommandTreeAction } from './CommandTreeAction';
import { CommandTreeCollapsibleSection } from './CommandTreeCollapsibleSection';
import { CommandTreeTargetHeader } from './CommandTreeTargetHeader';
import { getCommandActionTargetDisplayLabel } from '../../utils/commandTreeTargetSections';
import { getCommandTreeTargetPreview } from '../../utils/commandTreePreview';
import { useSecondaryTouchActivation } from '../../hooks/useSecondaryTouchActivation';
import { heldTargetPreviewRef } from '../../utils/heldTargetPreview';
import { DesktopCommandTargetPin } from './DesktopCommandTargetPin';
import { CommandTreeDirectionPad, isDirectionalEntryList } from './CommandTreeDirectionPad';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { isTutorialCommandChoice, isTutorialTarget } from '../../utils/tutorialHintCommands';
// --- Render Section ---
export const CommandTreeAccessTargets = ({controller, button, targets, onCommandExecuted, padOnly = false, heldMenu = false}: {
    controller: ReturnType<typeof useCommandTreeController>; button: CustomButton; targets: CommandActionTargetEntry[]; onCommandExecuted?: () => void; padOnly?: boolean; heldMenu?: boolean;
}) => {
    const access = useCommandTreeAccessTargets(controller, targets);
    const tutorialCommand = useTutorialHintCommand();
    const doors = access.sections.flatMap(section => section.entries.filter(entry => entry.hasDoor));
    const highlightedDoor = !controller.isHelpMode && isTutorialCommandChoice(button.command, tutorialCommand)
        ? (tutorialCommand === 'open exit' && doors.length === 1 ? doors[0]
            : doors.find(entry => isTutorialTarget(button.command, tutorialCommand, entry.doorName, entry.keyword))) : undefined;
    const touchActivation = useSecondaryTouchActivation();
    const renderedSections = access.sections.map(section => (
        <CommandTreeCollapsibleSection key={section.label} label={section.label}>
            {isDirectionalEntryList(section.entries) ? <CommandTreeDirectionPad entries={section.entries} ariaLabel={`${section.label} targets`}
                highlightedTargetId={highlightedDoor?.id}
                onPreview={entry => { const action = access.actionFor(entry, button); controller.game.setCommandPreview?.(getCommandTreeTargetPreview(action.command, entry.context, entry.parentNoun)); access.preview(entry); }}
                onSelect={(entry, event) => { controller.game.handleButtonClick(access.actionFor(entry, button), event, entry.context); onCommandExecuted?.(); }}/> : <div className="command-tree-section-commands" role="group" aria-label={`${section.label} targets`} tabIndex={0}>
                {section.entries.map(entry => {
                    const action = access.actionFor(entry, button);
                    const preview = () => {
                        controller.game.setCommandPreview?.(getCommandTreeTargetPreview(action.command, entry.context, entry.parentNoun));
                        access.preview(entry);
                    };
                    const row = <div ref={heldTargetPreviewRef(preview)} onClick={() => onCommandExecuted?.()}
                        onPointerEnter={event => { if (event.pointerType === 'mouse') preview(); }}
                        onFocus={event => { if (event.target instanceof Element && event.target.matches(':focus-visible')) preview(); }}>
                        <CommandTreeAction controller={controller} button={action} targetLabel={getCommandActionTargetDisplayLabel(entry)} targetGearRow={entry.gearRow} targetState={access.targetState(entry)}/>
                    </div>;
                    return controller.game.viewport?.isMobile !== false || heldMenu || padOnly ? <React.Fragment key={entry.id}>{row}</React.Fragment> : <DesktopCommandTargetPin key={entry.id} characterName={controller.game.characterName} command={button.command} entry={entry}>{row}</DesktopCommandTargetPin>;
                })}
            </div>}
        </CommandTreeCollapsibleSection>
    ));
    if (padOnly) return <div className="command-tree-ability-door-pad" aria-label={`Door directions for ${button.label}`}>
        {renderedSections.length ? renderedSections : <p className="command-tree-section-empty">No available doors.</p>}
    </div>;
    return <section className={`command-tree-branch terminal-inline-popover is-access-target-menu${heldMenu ? ' is-ability-side-branch command-tree-held-command-targets' : ''}`} aria-label={`Targets for ${button.label}`} {...touchActivation}>
        <CommandTreeTargetHeader/>
        {renderedSections}
        {!access.sections.length && <p className="command-tree-section-empty">No available targets.</p>}
    </section>;
};

