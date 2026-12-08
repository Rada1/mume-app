/** @file CommandTreeSocialTargets.tsx — Social theme → social → target columns beside the command list. */
import React from 'react';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { getCommandActionTargetDisplayLabel } from '../../utils/commandTreeTargetSections';
import {
    COMMAND_TREE_SOCIAL_THEMES, createSocialEmoteButton, type CommandTreeSocialEntry
} from '../../utils/commandTreeSocial';
import { useSecondaryTouchActivation } from '../../hooks/useSecondaryTouchActivation';
import { CommandTreeAction } from './CommandTreeAction';
import { CommandTreeCollapsibleSection } from './CommandTreeCollapsibleSection';
import { CommandTreeTargetHeader } from './CommandTreeTargetHeader';
import { DesktopCommandCategoryIcon } from './DesktopCommandCategoryIcon';
import { DesktopCommandPin } from './DesktopCommandPin';
import { DesktopCommandTargetPin } from './DesktopCommandTargetPin';
import { useDesktopCommandDefaults } from '../../hooks/useDesktopCommandDefaults';
import { DESKTOP_SOCIAL_COMMANDS } from '../../utils/desktopSocialCommands';
import { useMobileCommandTilesStore } from '../../stores/useMobileCommandTilesStore';
import './CommandTreeSocialTargets.css';

// --- Render Section ---
const Chevron = () => <span className="command-tree-row-chevron" aria-hidden="true">&#8249;</span>;
const POINT_DIRECTIONS = ['north', 'east', 'south', 'west', 'up', 'down'];
const MOBILE_PORTRAIT_THEME_LABELS: Record<string, string> = {
    signals: 'Sign', happy: 'Happy', sad: 'Sad', ponder: 'Think', angry: 'Angry', affection: 'Warm', silly: 'Silly'
};

export const CommandTreeSocialTargets = ({controller, button, targets, onCommandExecuted, heldMenu = false, desktopPin = false, heldSocialRelease}: {
    controller: ReturnType<typeof useCommandTreeController>; button: CustomButton; targets: CommandActionTargetEntry[];
    onCommandExecuted?: () => void; heldMenu?: boolean; desktopPin?: boolean;
    heldSocialRelease?: React.MutableRefObject<(() => void) | null>;
}) => {
    const isPortraitMobile = controller.game.viewport.isMobile && !controller.game.viewport.isLandscape;
    const [themeId, setThemeId] = React.useState<string | null>(() =>
        controller.game.viewport.isMobile ? COMMAND_TREE_SOCIAL_THEMES[0]?.id ?? null : null
    );
    const [selected, setSelected] = React.useState<CommandTreeSocialEntry | null>(null);
    const character = controller.game.characterName?.toLowerCase() || 'guest';
    const recent = useMobileCommandTilesStore(state => state.socialRecent[character]);
    const recordSocial = useMobileCommandTilesStore(state => state.recordSocial);
    const record = (entry: CommandTreeSocialEntry) => {
        if (controller.game.viewport.isMobile && !controller.isHelpMode && controller.game.gameState === 'playing' && !controller.game.isSpectateMode)
            recordSocial(character, entry.command);
    };
    const touchActivation = useSecondaryTouchActivation();
    const defaults = useDesktopCommandDefaults(controller.game.characterName);
    const defaultSocial = defaults.resolve('social', DESKTOP_SOCIAL_COMMANDS);
    const theme = COMMAND_TREE_SOCIAL_THEMES.find(entry => entry.id === themeId) ?? null;
    const isPoint = selected?.command === 'point';
    const roomTargets = isPoint
        ? controller.entries.filter(entry => entry.scope === 'room' && entry.category !== 'cat-exit'
            && ['players', 'npcs', 'objects'].includes(entry.group))
        : targets.filter(entry => entry.id !== 'command-panel-self');
    const branchClass = `command-tree-branch terminal-inline-popover is-social-branch${heldMenu ? ' is-ability-side-branch command-tree-held-command-targets' : ''}`;
    const chooseTheme = (id: string) => { if (heldSocialRelease) heldSocialRelease.current = null; setThemeId(id); setSelected(null); };
    const sendBare = (entry: CommandTreeSocialEntry) => {
        executeCommandPanelInput(controller.game, entry.command);
        record(entry);
        onCommandExecuted?.();
    };
    const chooseSocial = (entry: CommandTreeSocialEntry) => {
        if (heldSocialRelease) heldSocialRelease.current = () => sendBare(entry);
        setSelected(entry);
    };
    React.useEffect(() => () => { if (heldSocialRelease) heldSocialRelease.current = null; }, [heldSocialRelease]);
    return <>
        <section className={`${branchClass} is-social-themes-branch`} aria-label={`Themes for ${button.label}`} {...touchActivation}>
            {desktopPin && !controller.game.viewport.isMobile && <header className="desktop-command-category-header">
                <DesktopCommandCategoryIcon categoryId="social"/>
                <span className="desktop-command-category-header-title">Social</span>
            </header>}
            <CommandTreeTargetHeader/>
            <div className="command-tree-section-commands is-social-themes-list" role="group" aria-label="Social themes" tabIndex={0}>
                {COMMAND_TREE_SOCIAL_THEMES.map(entry => <button key={entry.id} type="button" data-menu-item="true" className="command-tree-row"
                    aria-label={entry.label} aria-expanded={themeId === entry.id} aria-pressed={themeId === entry.id}
                    onClick={() => chooseTheme(entry.id)}
                    onPointerEnter={event => { if (event.pointerType === 'mouse') chooseTheme(entry.id); }}>
                    <span className="command-tree-row-label">{isPortraitMobile ? (MOBILE_PORTRAIT_THEME_LABELS[entry.id] ?? entry.label) : entry.label}</span>
                    {!isPortraitMobile && <Chevron/>}
                </button>)}
            </div>
        </section>
        {theme && <section className={`${branchClass} is-social-list-branch`} aria-label={`${theme.label} socials`} {...touchActivation}>
            <CommandTreeCollapsibleSection label={theme.label}>
                <div className="command-tree-section-commands" role="group" aria-label={`${theme.label} socials`} tabIndex={0}>
                    {(controller.game.viewport.isMobile && recent?.length ? [...theme.socials].sort((a, b) => {
                        const aIndex = recent.indexOf(a.command), bIndex = recent.indexOf(b.command);
                        return (aIndex < 0 ? recent.length : aIndex) - (bIndex < 0 ? recent.length : bIndex);
                    }) : theme.socials).map(entry => {
                        const row = <button key={entry.command} type="button" data-menu-item="true" className="command-tree-row"
                        aria-expanded={entry.targeted ? selected?.command === entry.command : undefined}
                        onClick={() => entry.targeted && controller.game.viewport.isMobile ? chooseSocial(entry) : sendBare(entry)}
                        onPointerEnter={event => { if (event.pointerType === 'mouse' && entry.targeted) chooseSocial(entry); }}
                        onFocus={event => { if (!controller.game.viewport.isMobile && entry.targeted && event.currentTarget.matches(':focus-visible')) chooseSocial(entry); }}>
                        <span className="command-tree-row-label">{entry.label}</span>{entry.targeted && <Chevron/>}
                    </button>;
                        return desktopPin && !entry.targetOptions ? <DesktopCommandPin key={entry.command} label={entry.label}
                            selected={defaultSocial?.command === entry.command}
                            onSelect={() => defaults.setDefault('social', createSocialEmoteButton(entry, false))}>{row}</DesktopCommandPin> : row;
                    })}
                </div>
            </CommandTreeCollapsibleSection>
        </section>}
        {theme && selected && <section className={`${branchClass} is-social-targets-branch`} aria-label={`Targets for ${selected.label}`} {...touchActivation}>
            <CommandTreeCollapsibleSection label={selected.label}>
                <div className="command-tree-section-commands" role="group" aria-label={`${selected.label} targets`} tabIndex={0}>
                    {selected.targetOptions?.map(option => {
                        const command = `${selected.command} ${option}`;
                        const label = `${selected.label} ${option}`;
                        const row = <button key={option} type="button" data-menu-item="true" className="command-tree-row"
                            onClick={() => { executeCommandPanelInput(controller.game, command); record(selected); onCommandExecuted?.(); }}>
                            <span className="command-tree-row-label">{option[0].toUpperCase() + option.slice(1)}</span>
                        </button>;
                        return desktopPin ? <DesktopCommandPin key={option} label={label} selected={defaultSocial?.command === command}
                            onSelect={() => defaults.setDefault('social', createSocialEmoteButton({...selected, command, label}, false))}>{row}</DesktopCommandPin> : row;
                    })}
                    {!selected.targetOptions && <button type="button" data-menu-item="true" className="command-tree-row" onClick={() => sendBare(selected)}>
                        <span className="command-tree-row-label">No target</span>
                    </button>}
                    {isPoint && POINT_DIRECTIONS.map(direction => <button key={direction} type="button" data-menu-item="true" className="command-tree-row"
                        onClick={() => { executeCommandPanelInput(controller.game, `point ${direction}`); record(selected); onCommandExecuted?.(); }}>
                        <span className="command-tree-row-label">{direction[0].toUpperCase() + direction.slice(1)}</span>
                    </button>)}
                    {!selected.targetOptions && roomTargets.map(entry => {
                        const label = getCommandActionTargetDisplayLabel(entry);
                        const row = <div onClick={() => { record(selected); onCommandExecuted?.(); }}>
                            <CommandTreeAction controller={controller} button={createSocialEmoteButton(selected, true)} targetLabel={label}
                                targetState={{x: 0, y: 0, type: 'menu', setId: entry.category, category: entry.category, context: entry.context,
                                    keyword: entry.keyword, displayName: label, entityId: entry.id}}/>
                        </div>;
                        return desktopPin ? <DesktopCommandTargetPin key={entry.id} characterName={controller.game.characterName} command={selected.command} entry={entry}>{row}</DesktopCommandTargetPin> : <React.Fragment key={entry.id}>{row}</React.Fragment>;
                    })}
                    {!selected.targetOptions && !isPoint && !roomTargets.length && <p className="command-tree-section-empty">No one else is here.</p>}
                </div>
            </CommandTreeCollapsibleSection>
        </section>}
    </>;
};
