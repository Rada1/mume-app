/** @file DesktopCommandBar.tsx — Retro 6-group command bar with inline pinned shortcuts below the input. */
import React from 'react';
import type { CustomButton } from '../../types';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { DESKTOP_COMMAND_GROUPS, formatDesktopCommandSyntax, getAllDesktopCommands, type DesktopCommandGroupId } from '../../utils/desktopCommandGroups';
import { useDesktopPinnedCommandsStore } from '../../stores/useDesktopPinnedCommandsStore';
import { useUIStore } from '../../stores/useUIStore';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { executeDefaultCommandTarget } from '../../hooks/commandDefaultTarget';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useInputStore } from '../../stores/useInputStore';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { DesktopQuickPinPopover } from './DesktopQuickPinPopover';
import './DesktopCommandBar.css';
import './MobileRetroCommandBar.css';

// --- Logic Section ---
const FOCUS_INPUT_SELECTOR = '.command-dock-input-main textarea, .command-dock-input-main input[type="text"]';

export const runOrPrefillDesktopCommand = (
    button: CustomButton,
    controller: ReturnType<typeof useCommandTreeController>,
    tree: ReturnType<typeof useCommandTree>,
    event: React.MouseEvent<HTMLButtonElement>,
    preferTargetPicker = false
) => {
    const raw = button.command.trim();
    if (!raw) return;
    if (controller.isHelpMode) {
        controller.executeHelp(raw.split(/\s+/)[0]);
        return;
    }
    const needsArg = /%n|\$1|%p/i.test(raw);
    if (!needsArg) {
        executeCommandPanelInput(controller.game, raw, false, false, false, false, { shouldFocus: false, fromUi: true });
        return;
    }
    const targets = tree.targetsFor(button) || [];
    if (!preferTargetPicker && executeDefaultCommandTarget(controller, button, targets, event)) return;
    const prefix = raw.replace(/%n(?:\|[a-z]+)?|\$1|%p/gi, '').replace(/\s+/g, ' ').trim();
    useInputStore.getState().setInput(prefix ? `${prefix} ` : '');
    useInputStore.getState().requestTargetPicker();
    if (!controller.game.viewport?.isMobile) {
        const inputEl = document.querySelector<HTMLElement>(FOCUS_INPUT_SELECTOR);
        inputEl?.focus();
    }
};

// --- Render Section ---
export const DesktopCommandBar = ({
    activeGroup,
    onToggleGroup,
    showMovePad,
    onToggleMovePad,
    controller,
    tree,
    atShop,
    pinnedOnly = false,
}: {
    activeGroup: DesktopCommandGroupId | null;
    onToggleGroup: (groupId: DesktopCommandGroupId) => void;
    showMovePad?: boolean;
    onToggleMovePad?: () => void;
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    atShop: boolean;
    pinnedOnly?: boolean;
}) => {
    const characterName = controller.game.characterName;
    const pinnedCommands = useDesktopPinnedCommandsStore(state => state.getPinned(characterName));
    const togglePin = useDesktopPinnedCommandsStore(state => state.togglePin);
    const quickButtons = useUIStore(state => state.quickButtons);
    const addQuickButton = useUIStore(state => state.addQuickButton);
    const removeQuickButton = useUIStore(state => state.removeQuickButton);
    const allCommands = React.useMemo(() => getAllDesktopCommands(tree.grouped, atShop), [tree.grouped, atShop]);
    const commandByRaw = React.useMemo(() => new Map(allCommands.map(cmd => [cmd.command, cmd])), [allCommands]);
    const tutorialCommand = useTutorialHintCommand();
    const addTriggerRef = React.useRef<HTMLButtonElement>(null);
    const [pinPopoverRect, setPinPopoverRect] = React.useState<DOMRect | null>(null);

    const handleTogglePinPopover = () => {
        if (pinPopoverRect) {
            setPinPopoverRect(null);
            return;
        }
        if (addTriggerRef.current) {
            setPinPopoverRect(addTriggerRef.current.getBoundingClientRect());
        }
    };

    const pinnedButtons = React.useMemo(
        () => pinnedCommands
            .map(raw => commandByRaw.get(raw)
                || allCommands.find(cmd => cmd.command.trim().toLowerCase() === raw.trim().toLowerCase())
                || allCommands.find(cmd => cmd.command.trim().split(/\s+/)[0].toLowerCase() === raw.trim().split(/\s+/)[0].toLowerCase()))
            .filter((btn): btn is CustomButton => Boolean(btn)),
        [pinnedCommands, commandByRaw, allCommands]
    );

    return (
        <div className="desktop-command-bar" role="toolbar" aria-label="Desktop command bar">
            {!pinnedOnly && <nav className="desktop-command-bar-groups" aria-label="Command groups">
                {onToggleMovePad && (
                    <button
                        type="button"
                        className={`desktop-command-bar-tab${showMovePad ? ' is-active' : ''}`}
                        aria-pressed={Boolean(showMovePad)}
                        title={showMovePad ? 'Hide movement pad' : 'Show movement pad'}
                        onClick={onToggleMovePad}
                    >
                        [Move]
                    </button>
                )}
                {DESKTOP_COMMAND_GROUPS.map(group => {
                    const isOpen = activeGroup === group.id;
                    return (
                        <button
                            key={group.id}
                            type="button"
                            className={`desktop-command-bar-tab${isOpen ? ' is-active' : ''}`}
                            aria-expanded={isOpen}
                            onClick={() => onToggleGroup(group.id)}
                        >
                            [{group.label}]
                        </button>
                    );
                })}
            </nav>}

            <div className="desktop-command-bar-pinned" aria-label="Pinned commands">
                <span className="desktop-command-bar-pinned-label">pin:</span>
                {pinnedButtons.map(button => {
                    const color = getCommandTextColor(button.command, button.setId);
                    const label = button.label.replace(/%n/g, '').trim();
                    const syntax = formatDesktopCommandSyntax(button.command);
                    return (
                        <button
                            key={button.command}
                            type="button"
                            className="desktop-command-bar-pin"
                            style={color ? { color } : undefined}
                            title={`${label} — ${syntax}`}
                            data-tutorial-highlight={tutorialCommand && button.command.startsWith(tutorialCommand) ? 'true' : undefined}
                            onClick={event => runOrPrefillDesktopCommand(button, controller, tree, event)}
                        >
                            [{label}]
                        </button>
                    );
                })}
                {quickButtons.map((qb, index) => (
                    <button
                        key={qb.id}
                        type="button"
                        className="desktop-command-bar-pin"
                        style={qb.color ? { color: qb.color } : undefined}
                        title={index < 12 ? `[F${index + 1}] ${qb.command}` : qb.command}
                        onClick={() => executeCommandPanelInput(controller.game, qb.command, false, false, false, false, { shouldFocus: false, fromUi: true })}
                    >
                        [{qb.label}]
                    </button>
                ))}
                <button
                    ref={addTriggerRef}
                    type="button"
                    className={`desktop-command-bar-pin desktop-command-bar-pin-add${pinPopoverRect ? ' is-active' : ''}`}
                    aria-expanded={Boolean(pinPopoverRect)}
                    aria-label="Add or manage quick pins"
                    title="Add or manage quick pins"
                    onClick={handleTogglePinPopover}
                >
                    [+]
                </button>
                {pinPopoverRect && (
                    <DesktopQuickPinPopover
                        anchorRect={pinPopoverRect}
                        triggerRef={addTriggerRef}
                        pinnedButtons={pinnedButtons}
                        quickButtons={quickButtons}
                        onAddQuick={addQuickButton}
                        onRemoveQuick={removeQuickButton}
                        onUnpinCommand={raw => togglePin(characterName, raw)}
                        onClose={() => setPinPopoverRect(null)}
                    />
                )}
            </div>
        </div>
    );
};
