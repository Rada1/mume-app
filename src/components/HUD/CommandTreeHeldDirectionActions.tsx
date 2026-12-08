/** @file CommandTreeHeldDirectionActions.tsx — Movement, observation and door actions for a held direction. */
import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp } from 'lucide-react';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import { normalizeExitKey } from '../../utils/gmcpExitUtils';
import { isCommandTreeMoveAction } from '../../utils/commandTreeMovement';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { useSecondaryTouchActivation } from '../../hooks/useSecondaryTouchActivation';
import { EXIT_BUTTONS } from '../../constants/buttons/doors';
import { COMMAND_TREE_OBSERVATION_BUTTONS } from '../../utils/commandTreeObservation';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { matchesTutorialCommand } from '../../utils/tutorialHintCommands';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { MobileTerminalDirectionSheet } from './MobileTerminalDirectionSheet';
import './CommandIntentHeader.css';

// --- Held Direction Actions Section ---
const DIRECTION_LABELS: Record<string, string> = {n:'North', s:'South', e:'East', w:'West', u:'Up', d:'Down'};
const DIRECTION_ICONS: Record<string, typeof ArrowUp> = {
    n: ArrowUp, s: ArrowDown, e: ArrowRight, w: ArrowLeft, u: ChevronsUp, d: ChevronsDown
};

export const CommandTreeHeldDirectionActions = (props: {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    direction: string;
    onCommandExecuted?: () => void;
}) => {
    const retroDesktop = useSettingsStore(state => state.isRetroMode && state.theme === 'dark' && !state.isClassicMode)
        && props.controller.game.viewport?.isMobile === false;
    if (retroDesktop) {
        return <MobileTerminalDirectionSheet controller={props.controller} tree={props.tree} direction={props.direction}
            onExecuted={() => props.onCommandExecuted?.()}/>;
    }
    return <LegacyHeldDirectionActions {...props}/>;
};

const LegacyHeldDirectionActions = ({controller, tree, direction, onCommandExecuted}: {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    direction: string;
    onCommandExecuted?: () => void;
}) => {
    const directionLabel = DIRECTION_LABELS[normalizeExitKey(direction)] || direction;
    const tutorialCommand = useTutorialHintCommand();
    const touchActivation = useSecondaryTouchActivation();
    const directionalObservationButtons = [COMMAND_TREE_OBSERVATION_BUTTONS[0], EXIT_BUTTONS[0]];
    const movementButtons = [
        ...(tree.grouped[1]?.buttons ?? []).filter(button => tree.sectionFor(button) === 'Movement'
            && !isCommandTreeMoveAction(button) && !/^flee(?:\s|$)/i.test(button.command.trim())),
        ...directionalObservationButtons
    ];
    const doorButtons = (tree.grouped[1]?.buttons ?? []).filter(button => tree.sectionFor(button) === 'Doors'
        && !/^(?:call|say\s+open)(?:\s|$)/i.test(button.command.trim()));
    const sections = [{label:'Movement',buttons:movementButtons},{label:'Doors',buttons:doorButtons}]
        .filter(section => section.buttons.length > 0);
    const movementDisabled = controller.game.gameState !== 'playing' || controller.game.isSpectateMode;
    const targetForDirection = (button: CustomButton): CommandActionTargetEntry | undefined => {
        const matchesDirection = (entry: CommandActionTargetEntry) => entry.category === 'cat-exit'
            && normalizeExitKey(entry.keyword || entry.context.replace(/^exit\s+/i, '')) === normalizeExitKey(direction);
        return (tree.targetsFor(button) ?? []).find(matchesDirection);
    };
    const execute = (button: CustomButton, target: CommandActionTargetEntry | undefined, event: React.MouseEvent<HTMLButtonElement>) => {
        const verb = button.command.trim().split(/\s+/)[0].toLowerCase();
        const normalizedDirection = normalizeExitKey(direction);
        if (verb === 'look' || verb === 'scout') {
            const command = `${verb} ${normalizedDirection}`;
            if (controller.isHelpMode) controller.executeHelp(command, button.label);
            else {
                controller.game.executeCommand(command);
                controller.game.setCommandPreview?.(null);
            }
        } else if (tree.sectionFor(button) === 'Movement') {
            if (!movementDisabled) {
                if (controller.isHelpMode) controller.executeHelp(direction);
                else {
                    controller.game.executeCommand(direction);
                    controller.game.setCommandPreview?.(null);
                }
            }
        } else if (target) {
            const command = `${button.command.trim().split(/\s+/)[0]} exit ${normalizeExitKey(direction)}`;
            if (controller.isHelpMode) controller.executeHelp(command, button.label);
            else controller.game.handleButtonClick({...button,command},event,target.context,undefined,target.parentNoun);
        }
    };

    const normalizedDir = normalizeExitKey(direction);
    const DirectionIcon = DIRECTION_ICONS[normalizedDir];

    return <section className="command-tree-branch terminal-inline-popover command-tree-main-branch command-tree-held-direction-actions"
        aria-label={`${directionLabel} actions`} {...touchActivation}>
        <header className="desktop-command-category-header held-direction-header">
            {DirectionIcon && <DirectionIcon className="desktop-command-category-icon" aria-hidden="true" strokeWidth={2}/>}
            <span className="desktop-command-category-header-title">{directionLabel}</span>
        </header>
        <div className="held-direction-actions-scroll">
            {sections.map(section => <div key={section.label} className="command-intent-group"
                aria-label={`Held direction ${normalizedDir} ${section.label}`}>
                <div className="command-intent-group-header" style={{'--intent-color': section.label === 'Doors' ? '#f97316' : '#f8fafc'} as React.CSSProperties}>
                    <span className="command-intent-group-dot" aria-hidden="true"/><span>{section.label}</span>
                </div>
                <div className="command-tree-section-commands" role="group" aria-label={`${section.label} for ${directionLabel}`} tabIndex={0}>
                    {section.buttons.map(button => {
                        const verb = button.command.trim().split(/\s+/)[0].toLowerCase();
                        const target = section.label === 'Doors' || verb === 'scout' ? targetForDirection(button) : undefined;
                        const disabled = section.label === 'Movement'
                            ? movementDisabled || (verb === 'scout' && !target)
                            : !target;
                        const command = verb === 'look' || verb === 'scout' ? `${verb} ${normalizedDir}`
                            : section.label === 'Movement' ? direction
                            : `${verb} exit ${normalizedDir}`;
                        return <button type="button" key={button.id} className="command-tree-row" data-menu-item="true"
                            data-tutorial-highlight={!disabled && !controller.isHelpMode && (matchesTutorialCommand(command, tutorialCommand) || Boolean(target?.doorName && matchesTutorialCommand(`${verb} ${target.doorName}`, tutorialCommand))) || undefined}
                            disabled={disabled} title={disabled ? `No ${section.label === 'Doors' ? 'door action' : 'movement'} available ${directionLabel.toLowerCase()}` : command}
                            onPointerEnter={event => { if (event.pointerType === 'mouse' && !disabled) controller.game.setCommandPreview?.(command); }}
                            onFocus={event => { if (event.currentTarget.matches(':focus-visible') && !disabled) controller.game.setCommandPreview?.(command); }}
                            onClick={event => { execute(button,target,event); onCommandExecuted?.(); }}>
                            <span className="command-tree-row-label" style={{color:getCommandTextColor(button.command,button.setId)}}>{button.label.replace(/%n/g,'').trim()}</span>
                        </button>;
                    })}
                </div>
            </div>)}
        </div>
    </section>;
};
