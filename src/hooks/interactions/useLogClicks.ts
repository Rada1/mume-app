/** @file useLogClicks.ts — Handles inline log selection, targeting, and command interactions. */
import { useCallback, useEffect, useRef } from 'react';
import { InteractionDeps } from '../useInteractionHandlers';
import { EntityCapability } from '../../types';
import { getButtonCommand } from '../../utils/buttonUtils';
import { extractMumeKeyword, formatMumeTarget, formatNpcKeywordTarget, sanitizeGameTarget, isInsideRoomDescription } from '../../utils/gameUtils';
import { getEffectiveKeyword } from '../../utils/keywordUtils';
import { getInlineCategoryAxes, normalizeInlineCategoryId } from '../../utils/inlineCategoryAxes';
import { useUIStore } from '../../stores/useUIStore';
import { useAccountTargetStore } from '../../stores/useAccountTargetStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { handleLogHelpClick } from '../../utils/logHelpUtils';
import { getCorpseLogTarget } from '../../objects/corpseLogTarget';
import { getCorpseCommandKeyword } from '../../objects/objectTargetModel';

const getDuplicateCorpseOrdinal = (targetEl: HTMLElement, displayName: string): number | undefined => {
    const targetKeyword = getCorpseCommandKeyword(displayName);
    const message = targetEl.closest<HTMLElement>('.message');
    const log = message?.closest<HTMLElement>('.message-log');
    if (!message || !log) return undefined;
    const messages = Array.from(log.querySelectorAll<HTMLElement>('.message'));
    const targetIndex = messages.indexOf(message);
    if (targetIndex < 0) return undefined;
    let startIndex = targetIndex;
    while (startIndex > 0 && !messages[startIndex].classList.contains('is-room-name')) startIndex -= 1;
    const matching: HTMLElement[] = [];
    for (let index = startIndex; index <= targetIndex; index += 1) {
        for (const inline of Array.from(messages[index].querySelectorAll<HTMLElement>('.inline-btn'))) {
            if (!/\bcorpse\b/i.test(inline.innerText)) continue;
            if (getCorpseCommandKeyword(inline.innerText) === targetKeyword) matching.push(inline);
        }
    }
    if (matching.length < 2) return undefined;
    const occurrence = matching.indexOf(targetEl);
    return occurrence >= 0 ? occurrence + 1 : undefined;
};

export const getLogContainerParent = (targetEl: HTMLElement): string | undefined => {
    const message = targetEl.closest<HTMLElement>('.message');
    const log = message?.closest<HTMLElement>('.message-log');
    if (!message || !log) return undefined;
    const messages = Array.from(log.querySelectorAll<HTMLElement>('.message'));
    const targetIndex = messages.indexOf(message);
    if (targetIndex < 0) return undefined;
    for (let index = targetIndex - 1; index >= Math.max(0, targetIndex - 50); index -= 1) {
        const previous = messages[index];
        const text = previous.innerText.replace(/[\u001b\x1b]\[[0-9;]*[a-zA-Z]/g, '').replace(/\s+/g, ' ').trim();
        const match = text.match(/^In (?:your |the |an? |some )(.+?)\s*\((?:here|in inventory|worn[^)]*|wielded[^)]*|held[^)]*)\):(?:\s*\(all\))?\s*$/i)
            || text.match(/^When you look (?:in|inside) (?:your |the )?(.+?):(?:\s*\(all\))?\s*$/i);
        if (match) return extractMumeKeyword(match[1]);
        if (previous.classList.contains('is-room-name') || previous.classList.contains('user')) break;
    }
    return undefined;
};

const isLogBlankTapTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest('.inline-btn')) return false;
    return !!target.closest('.message-log, .log-card-drawer') && (
        target.classList.contains('message-log') ||
        target.classList.contains('log-card-drawer') ||
        target.classList.contains('log-bottom-spacer') ||
        target.classList.contains('message-content') ||
        target.classList.contains('content-row') ||
        target.classList.contains('message') ||
        target.hasAttribute('data-index')
    );
};

const stripAnsiCodes = (text: string): string => text.replace(/[\u001b\x1b\u2190]\[[0-9;]*[a-zA-Z]/g, '').trim();

export const useLogClicks = (deps: InteractionDeps, lookModFiredRef: React.MutableRefObject<boolean>, longPressJustFiredRef?: React.MutableRefObject<boolean>, heldBtnFiredRef?: React.MutableRefObject<boolean>) => {
    const {
        executeCommand, setInput, setTarget, triggerHaptic, btn, joystick, target, parley, setParley,
        setPopoverState, popoverState, viewport, ui, heldButton, heldButtonRef, setHeldButton,
        isTrackpadModifierActive, keywordOverrides, lastCommandContextRef,
        entities, selectedObjectIds, toggleObjectSelection, clearObjectSelection,
        playClickSound, playEffect, isSoundEnabled, initAudio, setAccountState, accountStageRef
    } = deps;

    const lastLogClickRef = useRef<number>(0);
    const lastBtnClickRef = useRef<number>(0);

    const isTrackpadModifierActiveRef = useRef(isTrackpadModifierActive);
    const isJoystickTargetActiveRef = useRef(joystick.isTargetModifierActive);
    const keywordOverridesRef = useRef(keywordOverrides);

    useEffect(() => { isTrackpadModifierActiveRef.current = isTrackpadModifierActive; }, [isTrackpadModifierActive]);
    useEffect(() => { isJoystickTargetActiveRef.current = joystick.isTargetModifierActive; }, [joystick.isTargetModifierActive]);
    useEffect(() => { keywordOverridesRef.current = keywordOverrides; }, [keywordOverrides]);

    const handleLogDoubleClick = useCallback((e: React.MouseEvent) => {
        let selection = window.getSelection()?.toString().trim();

        if (!selection) {
            const targetEl = (e.target instanceof HTMLElement) ? e.target.closest('.inline-btn') as HTMLElement : (e.target as any)?.parentElement?.closest('.inline-btn') as HTMLElement;
            if (targetEl) {
                selection = targetEl.getAttribute('data-context') || targetEl.innerText.trim();
            } else {
                const ev = e.nativeEvent as any;
                const isMob = window.innerWidth <= 768; // Use direct check as fallback
                const x = ev.clientX || (ev.touches?.[0]?.clientX);
                const y = ev.clientY || (ev.touches?.[0]?.clientY);

                if (x !== undefined && y !== undefined) {
                    let range: Range | null = null;
                    if ((document as any).caretRangeFromPoint) {
                        range = (document as any).caretRangeFromPoint(x, y);
                    }

                    if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) {
                        const offsets = [
                            { dx: -5, dy: -5 }, { dx: 5, dy: -5 },
                            { dx: -5, dy: 5 }, { dx: 5, dy: 5 },
                            { dx: 0, dy: -10 }, { dx: 0, dy: 10 }
                        ];
                        for (const offset of offsets) {
                            const r = (document as any).caretRangeFromPoint(x + offset.dx, y + offset.dy);
                            if (r && r.startContainer.nodeType === Node.TEXT_NODE) {
                                range = r;
                                break;
                            }
                        }
                    }

                    if (range) {
                        const node = range.startContainer;
                        const offset = range.startOffset;
                        if (node.nodeType === Node.TEXT_NODE) {
                            const text = node.textContent || "";
                            const beforeStr = text.slice(0, offset);
                            const afterStr = text.slice(offset);

                            const beforeWord = beforeStr.match(/(\w+)$/)?.[1] || "";
                            const afterWord = afterStr.match(/^(\w+)/)?.[1] || "";

                            selection = (beforeWord + afterWord).trim();
                        }
                    }
                }
            }
        }

        if (selection) {
            const cleanSelection = sanitizeGameTarget(selection) || selection;
            setTarget(cleanSelection);
            triggerHaptic(30);

            try {
                window.getSelection()?.removeAllRanges();
            } catch (err) {
                // Ignore failures to clear
            }
        }
    }, [setTarget, triggerHaptic]);

    const handleLogClick = useCallback((e: React.MouseEvent) => {
        initAudio(); // Sound fix
        // The landscape minimap shares the screen with the log; visible log targets remain interactive.

        if (handleLogHelpClick(e, executeCommand, viewport.isMobile)) {
            return;
        }

        const mumeLinkEl = (e.target instanceof HTMLElement)
            ? e.target.closest('a.mume-link') as HTMLAnchorElement | null
            : (e.target as any)?.parentElement?.closest?.('a.mume-link') as HTMLAnchorElement | null;
        if (mumeLinkEl) {
            const helpTopic = mumeLinkEl.getAttribute('data-help-topic');
            const isPlainLeftClick = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
            e.stopPropagation();
            if (helpTopic && isPlainLeftClick) {
                e.preventDefault();
                if (isSoundEnabled) playClickSound();
                if (viewport.isMobile) triggerHaptic(20);
                executeCommand(`help ${helpTopic}`);
            }
            return;
        }

        const clicked = e.target instanceof HTMLElement ? e.target : (e.target as Node | null)?.parentElement;
        const targetEl = clicked?.closest<HTMLElement>('.inline-btn')
            || clicked?.closest<HTMLElement>('.shop-log-row')?.querySelector<HTMLElement>('.inline-btn[data-category="cat-shop-stock"]')
            || clicked?.closest<HTMLElement>('.message-content')?.querySelector<HTMLElement>('.inline-btn[data-category="cat-practice-skill"]')
            || null;
        const isRoomDesc = !targetEl?.classList.contains('room-name-inline') && isInsideRoomDescription(targetEl);

        // Close shop panel if open when tapping log background (not on an inline button)
        if (useUIStore.getState().isShopOpen && !targetEl) {
            useUIStore.getState().setIsShopOpen(false);
        }

        const now = Date.now();

        const doubleTapThreshold = viewport.isMobile ? 400 : 300;

        if (targetEl) {
            if (now - lastBtnClickRef.current < doubleTapThreshold) {
                lastBtnClickRef.current = 0;
            }
            if (isSoundEnabled && !isRoomDesc) {
                const isTargetableInline = targetEl.getAttribute('data-targetable') !== 'false';
                const action = targetEl.getAttribute('data-action');
                if (!(isTargetableInline && action === 'menu')) {
                    playClickSound();
                }
            }
            lastBtnClickRef.current = now;
        } else {
            if (isLogBlankTapTarget(e.target)) {
                clearObjectSelection();
                setPopoverState(null);
                useAccountTargetStore.getState().closeMenu();
                if (viewport.isMobile && viewport.isLandscape && (parley?.active || parley?.mode === 'parley')) {
                    setParley(current => ({ ...current, active: false, mode: 'command', command: 'none', target: null, message: '' }));
                }
                lastLogClickRef.current = now;
                return;
            }
            if (now - lastLogClickRef.current < doubleTapThreshold) {
                lastLogClickRef.current = 0;
                handleLogDoubleClick(e);
                return;
            }
            lastLogClickRef.current = now;
            return;
        }
        
        const isLong = isJoystickTargetActiveRef.current;
        const isMod = isTrackpadModifierActiveRef.current;

        e.stopPropagation();
        e.preventDefault();

        if (targetEl.dataset.accountChoicePointerHandled === 'true') {
            delete targetEl.dataset.accountChoicePointerHandled;
            return;
        }

        // Account mode: tapping an account menu command
        if (targetEl.classList.contains('account-menu-cmd')) {
            const cmd = targetEl.getAttribute('data-context');
            if (cmd) {
                const lower = cmd.toLowerCase();
                // info/practice need a character target — open the picker on tap
                if (lower === 'info' || lower === 'practice') {
                    triggerHaptic(20);
                    useAccountTargetStore.getState().openMenu(lower as 'info' | 'practice');
                    return;
                }
                triggerHaptic(20);
                executeCommand(cmd);
                return;
            }
        }

        // Account mode: tapping a character selects its row without opening an action popover.
        if (targetEl.classList.contains('account-char-name') && setAccountState) {
            const name = targetEl.getAttribute('data-context') || targetEl.innerText.trim();
            if (name) {
                setAccountState(prev => {
                    const char = prev.characters.find(c => c.name === name);
                    return char
                        ? { ...prev, selectedCharacter: char, charSelectTab: null, charInfoLines: [], charPracticeLines: [] }
                        : prev;
                });
                triggerHaptic(30);
                return;
            }
        }

        const cmd = targetEl.getAttribute('data-cmd');
        const context = targetEl.getAttribute('data-context');
        const action = targetEl.getAttribute('data-action');
        const fromDrawerStr = targetEl.getAttribute('data-from-drawer');
        const fromDrawer = fromDrawerStr === 'true';
        const rawCategory = targetEl.getAttribute('data-category');
        const explicitParentNoun = targetEl.getAttribute('data-parent-noun') || undefined;
        const hasDoorAttr = targetEl.getAttribute('data-has-door');
        const isClosedAttr = targetEl.getAttribute('data-exit-closed');
        const hasDoor = hasDoorAttr === 'true' ? true : hasDoorAttr === 'false' ? false : undefined;
        const isClosed = isClosedAttr === 'true' ? true : isClosedAttr === 'false' ? false : undefined;
        const menuDisplay = targetEl.getAttribute('data-menu-display') as 'dial' | 'list' || undefined;
        const rawContextStr = context || targetEl.innerText.trim();
        const effectiveContextStr = rawContextStr && keywordOverridesRef.current[rawContextStr] ? keywordOverridesRef.current[rawContextStr] : rawContextStr;
        const displayName = stripAnsiCodes(targetEl.getAttribute('data-display-name') || targetEl.innerText.trim() || rawContextStr);
        const corpseOrdinal = getDuplicateCorpseOrdinal(targetEl, displayName);
        const corpse = getCorpseLogTarget(displayName, effectiveContextStr, rawCategory || cmd, corpseOrdinal);
        const inferredParentNoun = explicitParentNoun || (getInlineCategoryAxes(rawCategory || cmd).isObject
            ? getLogContainerParent(targetEl) : undefined);
        const parentNoun = explicitParentNoun || inferredParentNoun;
        const category = corpse?.category || (inferredParentNoun && !explicitParentNoun ? 'cat-container-item' : rawCategory);
        const categoryAxes = getInlineCategoryAxes(category || cmd);
        const contextStr = corpse?.context || formatMumeTarget(effectiveContextStr) || effectiveContextStr;

        const entityId = targetEl.getAttribute('data-id') || '';

        const resolvedKeyword = corpse?.context || getEffectiveKeyword(
            displayName,
            targetEl.innerHTML,
            entityId ? entities[entityId] : undefined,
            keywordOverridesRef.current
        );

        const activeHeldButton = heldButtonRef?.current || heldButton;
        const isTargetableInline = targetEl.getAttribute('data-targetable') !== 'false';
        // Remote allies aren't in the room — "look"/"con" always fail or hang for
        // them, so identify via "whois" instead.
        const isRemoteCharacter = categoryAxes.isCharacter && categoryAxes.location === 'none';
        const getInspectState = () => {
            const shouldWhois = isTargetableInline && action === 'menu' && categoryAxes.isTargetable && isRemoteCharacter;
            return {
                // Look and consider are explicit commands that print into the log.
                // Only remote allies need captured inspection details.
                hasInspectionCard: shouldWhois,
                isCapturingWhois: false,
                capturedWhoisLines: undefined,
                whoisTarget: undefined,
                isCapturingWho: false,
                capturedWhoLines: undefined,
                isCapturingWhere: false,
                capturedWhereLines: undefined,
                isCapturingRoomAction: false,
                roomActionKind: undefined,
                capturedRoomActionLines: undefined,
            };
        };

        const sourceButton = activeHeldButton
            ? btn.buttons.find(b => b.id === activeHeldButton.id)
            : null;

        if (isTargetableInline && activeHeldButton && sourceButton?.actionType !== 'modifier' && !activeHeldButton.didFire && !activeHeldButton.id.startsWith('log-inline-')) {
            const flashTargetEl = () => {
                targetEl.classList.add('pressed');
                setTimeout(() => targetEl.classList.remove('pressed'), 350);
            };

            if (sourceButton) {
                const resolved = getButtonCommand(sourceButton, activeHeldButton.dx || 0, activeHeldButton.dy || 0, contextStr, undefined, activeHeldButton.modifiers || [], joystick, target, isLong, activeHeldButton.commandPrefixes || []);
                if (resolved?.cmd) {
                    lastCommandContextRef.current = { context: rawContextStr, displayText: targetEl.innerText.trim() };
                    flashTargetEl();
                    executeCommand(resolved.cmd);
                    setHeldButton((prev: any) => prev ? { ...prev, lastTargetFireAt: Date.now() } : null);
                    if (heldBtnFiredRef) heldBtnFiredRef.current = true;
                    triggerHaptic(60);
                    return;
                }
            }

            let finalCmd = isLong ? (activeHeldButton.longCommand || activeHeldButton.baseCommand) : activeHeldButton.baseCommand;

            if (finalCmd) {
                if (contextStr) {
                    if (finalCmd.includes('%n')) finalCmd = finalCmd.replace(/%n/g, contextStr);
                    else finalCmd = `${finalCmd} ${contextStr}`;
                }
                finalCmd = [...(activeHeldButton.commandPrefixes || []), finalCmd].filter(Boolean).join(' ');

                lastCommandContextRef.current = { context: rawContextStr, displayText: targetEl.innerText.trim() };
                flashTargetEl();
                executeCommand(finalCmd);
                setHeldButton((prev: any) => prev ? { ...prev, lastTargetFireAt: Date.now() } : null);
                if (heldBtnFiredRef) heldBtnFiredRef.current = true;
                triggerHaptic(60);
                return;
            }
        } else if (isTargetableInline && (isLong || isTrackpadModifierActiveRef.current)) {
            if (lookModFiredRef.current) {
                lookModFiredRef.current = false;
                return;
            }
            if (contextStr) {
                executeCommand(`look ${contextStr}`);
                joystick.setIsJoystickConsumed(true);
                triggerHaptic(60);
                return;
            }
        }

        if (heldBtnFiredRef?.current) {
            heldBtnFiredRef.current = false;
            return;
        }

        // --- First tap: select a targetable entity ---
        const tapAxes = getInlineCategoryAxes(category);
        const isEntityTap =
            (isTargetableInline || tapAxes.isObject) &&
            entityId &&
            action === 'menu' &&
            (tapAxes.isTargetable || tapAxes.isObject) &&
            !isLong &&
            !isMod;
        if (isEntityTap) {
            const commandPanel = useCommandPanelStore.getState();
            if (!viewport.isMobile) commandPanel.setIsOpen(true);

            const shopStore = useUIStore.getState();
            if (shopStore.isShopOpen && shopStore.heldShopAction === 'compare' && shopStore.compareFirstTarget !== null) {
                triggerHaptic(30);
                executeCommand(`compare ${shopStore.compareFirstTarget} ${contextStr}`);
                shopStore.setHeldShopAction(null);
                shopStore.setCompareFirstTarget(null);
                return;
            }

            // A target tap opens the mobile command panel without bringing up the soft keyboard.
            if (viewport.isMobile) {
                const activeElement = document.activeElement;
                if (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement) {
                    activeElement.blur();
                }
            }

            const glowColor = targetEl.style.getPropertyValue('--glow-color').trim();
            const accentColor = getComputedStyle(targetEl).color || glowColor || targetEl.style.color || undefined;
            const isAlreadySelected = shopStore.selectedTarget?.id === entityId;
            const isSameOpenMenu = isAlreadySelected && popoverState?.entityId === entityId;
            if (isSameOpenMenu && viewport.isMobile && !tapAxes.isObject) {
                setPopoverState(null);
                triggerHaptic(10);
                return;
            }
            if (!isAlreadySelected || tapAxes.isObject) {
                toggleObjectSelection({
                    id: entityId,
                    setId: cmd || undefined,
                    category: category || undefined,
                    context: contextStr || undefined,
                    displayName,
                    keyword: resolvedKeyword || undefined,
                    accentColor,
                    menuDisplay,
                    parentNoun,
                });
            }
            if (tapAxes.isObject && !useUIStore.getState().selectedObjects.length) {
                setPopoverState(null);
                return;
            }
            const rect = targetEl.getBoundingClientRect();
            const sourceRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
            setPopoverState({
                x: rect.left + rect.width / 2,
                y: rect.bottom,
                sourceHeight: rect.height,
                sourceRect,
                setId: cmd || category || 'selection',
                category: category || undefined,
                context: contextStr || undefined,
                displayName,
                keyword: resolvedKeyword || undefined,
                entityId,
                menuDisplay,
                accentColor,
                preferSide: 'top',
                parentNoun,
                hasDoor,
                isClosed,
                isRoomDescription: isRoomDesc,
                ...getInspectState()
            });
            if (!isRoomDesc) {
                playEffect('actionmenu');
            }
            targetEl.classList.add('menu-active');
            triggerHaptic(20);
            return;
        }

        if (action === 'menu') {
            const glowColor = targetEl.style.getPropertyValue('--glow-color').trim();
            const accentColor = glowColor || targetEl.style.color || undefined;
            const isTargetHighlight = targetEl.classList.contains('target-highlighter') || targetEl.classList.contains('is-target');

            // Toggle logic: If clicking the same non-highlight button, close the popover
            if (viewport.isMobile && !isTargetHighlight && popoverState && popoverState.entityId === entityId && popoverState.setId === (cmd || 'selection')) {
                setPopoverState(null);
                triggerHaptic(10);
                return;
            }

            // Coordinate acquisition with safety fallbacks
            const rect = targetEl.getBoundingClientRect();
            const sourceRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
            setPopoverState({
                x: rect.left + rect.width / 2,
                y: rect.bottom,
                sourceHeight: rect.height,
                sourceRect,
                setId: cmd || 'selection',
                category: category || undefined,
                context: context || undefined,
                displayName,
                keyword: resolvedKeyword || undefined,
                entityId: entityId || undefined,
                menuDisplay,
                accentColor,
                preferSide: 'top',
                parentNoun,
                isRoomDescription: isRoomDesc,
                ...getInspectState()
            });
            if (!isRoomDesc) {
                playEffect('actionmenu');
            }
            targetEl.classList.add('menu-active');
            triggerHaptic(20);

        } else if ((action === 'command' || action === 'preload') && cmd) {
            let finalCmd = cmd;
            if (contextStr) {
                if (finalCmd.includes('%n') || finalCmd.includes('$1')) {
                    finalCmd = finalCmd.replace(/%n/g, contextStr).replace(/\$1/g, contextStr);
                } else {
                    finalCmd = `${finalCmd} ${contextStr}`;
                }
            }

            if (action === 'preload' || finalCmd.startsWith('input:')) {
                const isInputPrefix = finalCmd.startsWith('input:');
                const prefill = isInputPrefix ? finalCmd.slice(6) : (finalCmd + (finalCmd.endsWith(' ') ? '' : ' '));
                setInput(prefill);

                const shouldFocus = !viewport.isMobile || isInputPrefix;
                if (shouldFocus) {
                    setTimeout(() => {
                        const inputEl = document.querySelector('input') as HTMLInputElement;
                        if (inputEl) {
                            const wasReadOnly = inputEl.readOnly;
                            if (isInputPrefix && viewport.isMobile) inputEl.readOnly = false;
                            inputEl.focus();
                            if (isInputPrefix && viewport.isMobile) {
                                setTimeout(() => { if (inputEl) inputEl.readOnly = wasReadOnly; }, 100);
                            }
                            const len = inputEl.value.length;
                            inputEl.setSelectionRange(len, len);
                        }
                    }, 10);
                }
            } else {
                const isSilent = targetEl.getAttribute('data-silent') === 'true' || isRoomDesc;
                if (context) lastCommandContextRef.current = { context, displayText: targetEl.innerText.trim() };
                executeCommand(finalCmd, isSilent, false, false, fromDrawer, { shouldFocus: false });
            }
            triggerHaptic(40);
        }

        const accountStage = targetEl.getAttribute('data-account-stage');
        if (accountStage && setAccountState) {
            const stage = accountStage as any;
            accountStageRef.current = stage;
            setAccountState(prev => ({ ...prev, stage }));
        }
    }, [handleLogDoubleClick, viewport.isMobile, viewport.isLandscape, heldButton, executeCommand, setHeldButton, triggerHaptic, setPopoverState, setInput, setTarget, setParley, parley, ui.mapExpanded, entities, btn, joystick, target, lastCommandContextRef, selectedObjectIds, toggleObjectSelection, clearObjectSelection, isSoundEnabled, playClickSound, playEffect, lookModFiredRef, initAudio, setAccountState, accountStageRef]);

    return { handleLogClick, handleLogDoubleClick };
};
