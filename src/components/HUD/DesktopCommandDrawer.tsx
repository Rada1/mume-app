/** @file DesktopCommandDrawer.tsx — Unified left-anchored retro command category browser with pinning. */
import React from 'react';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import {
    DESKTOP_COMMAND_GROUPS,
    formatDesktopCommandSyntax,
    getDesktopCommandGroupSubgroups,
    type DesktopCommandGroupId,
} from '../../utils/desktopCommandGroups';
import { useDesktopPinnedCommandsStore } from '../../stores/useDesktopPinnedCommandsStore';
import { useDesktopCommandPaletteStore } from '../../stores/useDesktopCommandPaletteStore';
import { useLeftCommandPanelPosition } from '../../hooks/useLeftCommandPanelPosition';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { getRetroCastSpell, getRetroCommandType } from '../../utils/retroCommandLabels';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { runOrPrefillDesktopCommand } from './DesktopCommandBar';

// --- Render Section ---
export const DesktopCommandDrawer = ({
    groupId,
    onClose,
    controller,
    tree,
    atShop,
}: {
    groupId: DesktopCommandGroupId;
    onClose: () => void;
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    atShop: boolean;
}) => {
    const isSuggestionPopupOpen = useDesktopCommandPaletteStore(state => state.isSuggestionPopupOpen);
    const isRetroMode = useSettingsStore(state => state.isRetroMode);
    const panelStyle = useLeftCommandPanelPosition(!isSuggestionPopupOpen);
    const characterName = controller.game.characterName;
    const pinnedCommands = useDesktopPinnedCommandsStore(state => state.getPinned(characterName));
    const togglePin = useDesktopPinnedCommandsStore(state => state.togglePin);

    React.useEffect(() => () => {
        controller.game.setCommandPreview?.(null);
    }, [controller.game]);

    React.useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target) return;
            if (target.closest('.desktop-command-drawer, .desktop-command-bar, .command-dock-input-main, .command-suggestion-popup')) return;
            onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('pointerdown', onPointerDown, true);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('pointerdown', onPointerDown, true);
        };
    }, [onClose]);

    const groupDef = DESKTOP_COMMAND_GROUPS.find(entry => entry.id === groupId);
    const subgroups = React.useMemo(
        () => getDesktopCommandGroupSubgroups(groupId, tree.grouped, atShop),
        [groupId, tree.grouped, atShop]
    );

    // Publish the active category while the full drawer yields its slot to suggestions.
    const railCommands = React.useMemo(() => subgroups.flatMap(subgroup => subgroup.commands), [subgroups]);
    const chooseRef = React.useRef({ controller, tree });
    chooseRef.current = { controller, tree };
    React.useEffect(() => {
        const rail = {
            commands: railCommands,
            choose: (button: (typeof railCommands)[number], event: React.MouseEvent<HTMLButtonElement>) =>
                runOrPrefillDesktopCommand(button, chooseRef.current.controller, chooseRef.current.tree, event, true)
        };
        useDesktopCommandPaletteStore.getState().setRail(rail);
        return () => {
            if (useDesktopCommandPaletteStore.getState().rail === rail) useDesktopCommandPaletteStore.getState().setRail(null);
        };
    }, [railCommands]);

    // Yield the shared left-of-command-bar slot whenever live command/target/spell suggestions are active.
    if (isSuggestionPopupOpen || !panelStyle) return null;

    const showSubheaders = subgroups.length > 1;

    return (
        <section
            className="desktop-command-drawer"
            style={panelStyle}
            aria-label={`${groupDef?.label || 'Commands'} drawer`}
        >
            <header className="desktop-command-drawer-header">
                <div className="desktop-command-drawer-title-row">
                    <span className="desktop-command-drawer-ascii" aria-hidden="true">┌─</span>
                    <span className="desktop-command-drawer-title">{groupDef?.label || 'Commands'}</span>
                    <span className="desktop-command-drawer-ascii" aria-hidden="true">─┐</span>
                </div>
                <button
                    type="button"
                    className="desktop-command-drawer-close"
                    onClick={onClose}
                    aria-label="Close commands"
                >
                    [×]
                </button>
            </header>

            <div className="desktop-command-drawer-body">
                {subgroups.length === 0 ? (
                    <p className="desktop-command-drawer-empty">No commands available.</p>
                ) : (
                    subgroups.map(sub => (
                        <div key={sub.id} className="desktop-command-drawer-section">
                            {showSubheaders && (
                                <div className="desktop-command-drawer-subheader">{sub.label}</div>
                            )}
                            <div className="desktop-command-drawer-grid">
                                {sub.commands.map(button => {
                                    const label = button.label.replace(/%n/g, '').trim();
                                    const isSpell = isRetroMode && Boolean(getRetroCastSpell(button.command));
                                    const syntax = isRetroMode ? undefined : formatDesktopCommandSyntax(button.command);
                                    const commandType = isRetroMode ? getRetroCommandType(button.command) : undefined;
                                    const color = getCommandTextColor(button.command, button.setId);
                                    const isPinned = pinnedCommands.includes(button.command);
                                    return (
                                        <div
                                            key={button.id}
                                            className="desktop-command-drawer-row"
                                            onPointerEnter={event => {
                                                if (syntax && event.pointerType === 'mouse') controller.game.setCommandPreview?.(syntax);
                                            }}
                                            onPointerLeave={event => {
                                                if (syntax && event.pointerType === 'mouse') controller.game.setCommandPreview?.(null);
                                            }}
                                        >
                                            <button
                                                type="button"
                                                className="desktop-command-drawer-cmd"
                                                onClick={event => {
                                                    runOrPrefillDesktopCommand(button, controller, tree, event);
                                                }}
                                            >
                                                <span className="desktop-command-drawer-name" style={color ? { color } : undefined}>
                                                    {isSpell ? <><span className="retro-cast-prefix">Cast </span>'{label}'</> : label}
                                                </span>
                                                {syntax && <code className="desktop-command-drawer-syntax">{syntax}</code>}
                                                {commandType && <span className="desktop-command-drawer-syntax desktop-command-drawer-type">{commandType}</span>}
                                            </button>
                                            <button
                                                type="button"
                                                className={`desktop-command-drawer-pin${isPinned ? ' is-pinned' : ''}`}
                                                aria-pressed={isPinned}
                                                aria-label={isPinned ? `Unpin ${label}` : `Pin ${label} to command bar`}
                                                title={isPinned ? 'Unpin command' : 'Pin command to bar'}
                                                onClick={() => togglePin(characterName, button.command)}
                                            >
                                                {isRetroMode ? (isPinned ? '−' : '+') : (isPinned ? '★' : '☆')}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </section>
    );
};
