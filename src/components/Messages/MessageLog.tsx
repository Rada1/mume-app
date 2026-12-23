/**
 * @file MessageLog.tsx
 * @description Renders the MUME game client message log, supporting virtual scrolling, theme styles, text reveal animations, and block headers.
 */

// --- Logic Section ---
import React, { useCallback, useMemo, useEffect, useRef } from 'react';
import { withUiProfiler } from '../Utility/UiProfiler';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { focusVisibleCommandInput } from '../../utils/focusVisibleCommandInput';
import { commandLatency } from '../../utils/commandLatency';
import { recordLogRowDrift } from '../../utils/logStabilityTelemetry';
import { 
    MessageSquare, CloudSun, Footprints,
    ArrowUp, ArrowDown, ArrowLeft, ArrowRight,
    ChevronsUp, ChevronsDown, ChevronDown, ChevronRight, Heart, Zap,
    ArrowUpLeft, ArrowUpRight, ArrowDownLeft, ArrowDownRight
} from 'lucide-react';
import { GmcpOccupant, Message, Token, UrlToken } from '../../types';
import { ansiConvert } from '../../utils/ansi';
import { sanitizeMumeHtml } from '../../utils/securityUtils';
import { buildMumeLinkTitle, extractMumeHelpTopicFromUrl, sanitizeMumeLinkHref } from '../../utils/mumeLinkXml';
import { TokenRenderer } from './TokenRenderer';
import { isFullOpacityNotice } from '../../utils/logEmphasis';
import { classifyEventLineColor, classifyGroupmateCombatLine } from '../../utils/eventLineColor';
import { hasInlinePromptModes, PromptInlineControls } from './PromptInlineControls';
import { PromptLineDisplay } from './PromptLineDisplay';
import { useVirtualizer, defaultRangeExtractor, measureElement } from '@tanstack/react-virtual';
import PracticeSkillCard from '../Practice/PracticeSkillCard';
import PracticeHeaderCard from '../Practice/PracticeHeaderCard';
import PracticeClassHeaderCard from '../Practice/PracticeClassHeaderCard';
import PracticeColumnHeaderCard from '../Practice/PracticeColumnHeaderCard';
import { useMessageLogPlayback, useMessageLogRender, useMessageLogShell, useTokenHighlight } from '../../context/GameContext';
import { useMessageStore } from '../../stores/useMessageStore';
import { useModeStore } from '../../stores/useModeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useShallow } from 'zustand/react/shallow';
import { decodeCommandEntities } from '../../utils/commandTextUtils';
import { SentCommandText } from './SentCommandText';
import { getRetroScoreReadings, RetroScoreReadout } from './RetroScoreReadout';
import { isScoreVitalsLine, ScoreVitalsRegenLine } from './ScoreVitalsRegenLine';
import { useActionTimerStore } from '../../stores/useActionTimerStore';
import { getRoomTerrainVisualKey, getRoomTerrainGlowColor } from '../../utils/roomTerrainVisuals';
import { formatMovementArrow, getMovementDirectionLabel, normalizeMovementDirection } from '../../utils/movementDirections';
import { RunnerIcon } from '../HUD/PromptBox';
import { MobileHeaderTime } from '../HUD/MobileHeaderTime';
import { HeaderEnvironmentStrip } from '../HUD/HeaderEnvironmentStrip';
import { useLiveLogPaneResize } from '../../hooks/useLiveLogPaneResize';
import { useLogJitterMonitor } from '../../hooks/useLogJitterMonitor';
import { useStickyRoomName } from '../../hooks/useStickyRoomName';
import { getLatestRoomHeadingIndex, getRoomDescriptionEndIndex } from '../../utils/stickyRoomName';
import { useRoomStore } from '../../stores/useRoomStore';
import { StickyRoomDescription } from './StickyRoomDescription';
import { RoomTitleBadge } from './RoomTitleBadge';
import { MobileMapInfoControls } from './MobileMapInfoControls';
import { MobileMapExpandButton } from './MobileMapExpandButton';
import { PinnedGearReport } from './PinnedGearReport';
import { ContainerSelectAllInline, GearSelectAllInline } from './GearSelectAllInline';
import { useCurrentMapRoomNote } from '../../hooks/useCurrentMapRoomNote';
import { parseEntityCountPrompt } from '../../utils/entityCountPrompt';
import { getCollapsedCombatTokens } from '../../utils/combatMessageCollapse';
import { groupObsidianLogHints, isAudibleLogNotice } from '../../utils/obsidianLogHints';
import { getLogGrayscale, getRecentLogColors } from '../../utils/logRecency';
import { buildLogInspectionDisplay, type InspectionRow } from '../../utils/logInspectionRows';
import { getLatestSpectatePromptIndex } from '../../utils/spectateLogPrompt';
import { getZoneColor } from '../../utils/zoneColors';
import { numberLogObjects } from '../../utils/logObjectOrdinals';
import { ObsidianLogHint } from './ObsidianLogHint';
import {
    buildCollapsibleRoomDisplay,
    hasMergedRoomDescription,
    extractRoomDescriptionPreview
} from '../../utils/roomDescriptionCollapse';

const formatTimestamp = (ts: number) => {
    const date = new Date(ts);
    return `[${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}]`;
};

const getGearHeaderLocation = (message: Message): 'inventory' | 'worn' | null => {
    const text = (message.textOnly || message.textRaw || '').replace(/[\u001b\x1b]\[[0-9;]*[a-zA-Z]/g, '').trim();
    if (/^you are carrying:?$/i.test(text)) return 'inventory';
    if (/^you are using:?$/i.test(text)) return 'worn';
    return null;
};

const entityCountPromptCache = new WeakMap<Message, boolean>();
const isEntityCountPromptMessage = (message: Message): boolean => {
    if (message.type !== 'game') return false;
    const cached = entityCountPromptCache.get(message);
    if (cached !== undefined) return cached;
    const matched = Boolean(parseEntityCountPrompt(message.textOnly || message.textRaw || ''));
    entityCountPromptCache.set(message, matched);
    return matched;
};

type ItemActionAnimation = 'get' | 'drop' | 'wear' | 'remove';

// These are confirmation lines emitted by the game, not the commands the player
// typed. Keeping the visual cue here makes it work for buttons, aliases, and
// manually typed commands alike.
const getItemActionAnimation = (text: string): ItemActionAnimation | null => {
    if (/^you\s+(?:(?:\w+\s+){0,3})?(?:get|take|pick)\b/i.test(text)) return 'get';
    if (/^you\s+(?:(?:\w+\s+){0,3})?drop\b/i.test(text)) return 'drop';
    if (/^you\s+(?:(?:\w+\s+){0,3})?(?:wear|put on|wield|hold|fasten|sling|slip|tie|buckle|don|drape|loop|attach|wrap)\b/i.test(text)) return 'wear';
    if (/^you\s+(?:(?:\w+\s+){0,3})?(?:remove|stop using)\b/i.test(text)) return 'remove';
    return null;
};

// Account output intentionally bypasses the entity tokenizer to preserve terminal
// formatting. Wrap only its visible HTML text nodes so the login screen can still
// participate in the continuous word-by-word ripple.
const wrapHtmlWordsForRipple = (html: string): string => {
    let wordIndex = 0;
    return html.replace(/(>|^)([^<]+)(?=<|$)/g, (_match, boundary: string, text: string) => {
        const wrappedText = text.replace(/(\S+)(\s*)/g, (_wordMatch, word: string, trailingSpace: string) => {
            const wrappedWord = `<span class="log-text-word" style="--word-idx:${wordIndex}">${word}</span>`;
            wordIndex += 1;
            return `${wrappedWord}${trailingSpace}`;
        });
        return `${boundary}${wrappedText}`;
    });
};

const arrowToDirection: Record<string, string> = {
    '\u2191': 'n',
    '\u2193': 's',
    '\u2192': 'e',
    '\u2190': 'w',
    '\u2197': 'ne',
    '\u2196': 'nw',
    '\u2198': 'se',
    '\u2199': 'sw',
    '\u21c8': 'u',
    '\u21ca': 'd',
    '\u25b2': 'u',
    '\u25bc': 'd'
};

const getMovementDisplay = (raw: string) => {
    const trimmed = raw.trim();
    const direction = normalizeMovementDirection(trimmed) || normalizeMovementDirection(arrowToDirection[trimmed]);
    const arrow = direction ? formatMovementArrow(direction) : trimmed;
    const label = direction ? getMovementDirectionLabel(direction) : 'movement';
    return { arrow, label, direction };
};

const renderClassicMessage = (msg: Message): React.ReactNode => {
    if (msg.tokens?.length) {
        return msg.tokens.map((token, index) => {
            if (token.type === 'url') {
                const urlToken = token as UrlToken;
                const safeHref = sanitizeMumeLinkHref(urlToken.href);
                if (!safeHref) return <span key={`url-${index}`} style={urlToken.style}>{urlToken.content}</span>;
                const helpTopic = extractMumeHelpTopicFromUrl(safeHref);
                return (
                    <a
                        key={`url-${index}`}
                        className="mume-link"
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-help-topic={helpTopic || undefined}
                        title={buildMumeLinkTitle(safeHref, helpTopic)}
                        style={urlToken.style}
                    >
                        {urlToken.content}
                    </a>
                );
            }
            const style = token.type === 'entity'
                ? token.metadata?.style
                : token.type === 'ansi' || token.type === 'text'
                    ? token.style
                    : undefined;
            return <span key={`${token.type}-${index}`} style={style}>{token.content}</span>;
        });
    }

    return <span dangerouslySetInnerHTML={{ __html: sanitizeMumeHtml(msg.html || ansiConvert.toHtml(msg.textRaw || '')) }} />;
};

const renderMovementArrowIcon = (direction: string | null, fallback: string) => {
    if (!direction) return fallback;
    switch (direction) {
        case 'n': return <ArrowUp size={11} strokeWidth={2.4} />;
        case 's': return <ArrowDown size={11} strokeWidth={2.4} />;
        case 'w': return <ArrowLeft size={11} strokeWidth={2.4} />;
        case 'e': return <ArrowRight size={11} strokeWidth={2.4} />;
        case 'u': return <ChevronsUp size={11} strokeWidth={2.4} />;
        case 'd': return <ChevronsDown size={11} strokeWidth={2.4} />;
        case 'nw': return <ArrowUpLeft size={11} strokeWidth={2.4} />;
        case 'ne': return <ArrowUpRight size={11} strokeWidth={2.4} />;
        case 'sw': return <ArrowDownLeft size={11} strokeWidth={2.4} />;
        case 'se': return <ArrowDownRight size={11} strokeWidth={2.4} />;
        default: return fallback;
    }
};

const ReplyButton = ({ msg, setParley, onReply }: { msg: Message, setParley: (p: any) => void, onReply: (e: React.MouseEvent) => void }) => {
    if (!msg.replyCommand) return null;

    return (
        <button
            className="reply-btn inline-btn"
            title={msg.replyTarget ? `Reply to ${msg.replyTarget}` : `Reply on ${msg.replyCommand}`}
            onClick={onReply}
            style={{ '--glow-color': msg.commColor } as React.CSSProperties}
        >
            <div className="reply-btn-icon">↩</div>
        </button>
    );
};

const ResourceGainBadge = ({ gain }: { gain?: Message['resourceGain'] }) => {
    if (!gain || gain.amount <= 0) return null;
    const label = gain.kind.toUpperCase();
    return (
        <span className={`resource-gain-badge ${gain.kind}`} aria-label={`Gained ${gain.amount} ${label}`}>
            +{gain.amount.toLocaleString()} {label}
        </span>
    );
};

const CurrentRoomMapNote = React.memo(() => {
    const roomNote = useCurrentMapRoomNote();
    if (!roomNote) return null;

    return (
        <div className="room-map-note">
            <span className="room-map-note-label">Note:</span>{' '}
            <span className="room-map-note-text">{roomNote}</span>
        </div>
    );
});


interface MessageLogProps {
    onLogClick: (e: React.MouseEvent) => void;
    onMouseUp?: (e: React.MouseEvent) => void;
    onPointerDown?: (e: React.PointerEvent) => void;
    onPointerUp?: (e: React.PointerEvent) => void;
    onDragStart?: (e: React.DragEvent) => void;
    onDragEnd?: (e: React.DragEvent) => void;
    onWheel?: (e: React.WheelEvent) => void;
}

const BRAILLE_SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] as const;

const BrailleSpinner: React.FC = () => {
    const [frame, setFrame] = React.useState(0);
    React.useEffect(() => {
        if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        const timer = window.setInterval(() => {
            setFrame(prev => (prev + 1) % BRAILLE_SPINNER_FRAMES.length);
        }, 70);
        return () => window.clearInterval(timer);
    }, []);
    return (
        <span className="command-pending-braille" aria-hidden="true">
            {BRAILLE_SPINNER_FRAMES[frame]}
        </span>
    );
};

const MessageItem = React.memo(({
    msg,
    useCompactPrompt = false,
    useOriginalPrompt = false,
    frameSpectatePrompt = false,
    alignCombatVitals = false,
    showCurrentRoomNote = false,
    inCombat,
    scrollToBottom,
    executeCommand,
    setParley,
    triggerHaptic,
    playClickSound,
    isTimestampEnabled,
    isNewbieMode,
    viewport,
    isTextRevealEnabled,
    isAwaitingResponse,
    showPendingSpinner,
    batchOffset = 0,
    colors,

    isDescriptionCollapsed = false,
    roomDescriptionPreview,
    roomHasContents = false,
    followsRoomName = false,
    followsUserCommand = false,
    followsEmptyLine = false,
    onToggleRoomDescription,
    isCombatDetailsCollapsed = false,
    onToggleCombatDetails,
    hintLines,
    inspectionRow,
    inspectionColumns,
    isGearInspection,
    showRetroScore,
}: {
    msg: Message,
    useCompactPrompt?: boolean,
    useOriginalPrompt?: boolean,
    frameSpectatePrompt?: boolean,
    alignCombatVitals?: boolean,
    showCurrentRoomNote?: boolean,
    executeCommand: (cmd: string, silent?: boolean) => void,
    inCombat: boolean,
    scrollToBottom?: (force?: boolean, immediate?: boolean, source?: string) => void;
    setParley?: (p: any) => void;
    triggerHaptic?: (ms: number) => void;
    playClickSound?: () => void;
    isTimestampEnabled?: boolean;
    isNewbieMode?: boolean;
    viewport: any;
    isTextRevealEnabled: boolean;
    isAwaitingResponse?: boolean,
    showPendingSpinner?: boolean,
    batchOffset?: number,

    isDescriptionCollapsed?: boolean;
    roomDescriptionPreview?: string;
    roomHasContents?: boolean;
    followsRoomName?: boolean;
    followsUserCommand?: boolean;
    followsEmptyLine?: boolean;
    onToggleRoomDescription?: () => void;
    isCombatDetailsCollapsed?: boolean;
    onToggleCombatDetails?: () => void;
    hintLines?: string[];
    inspectionRow?: InspectionRow;
    inspectionColumns?: number;
    isGearInspection?: boolean;
    showRetroScore?: boolean;
    colors?: {
        targetColor?: string;
        playerColor?: string;
        enemyColor?: string;
        neutralColor?: string;
        npcColor?: string;
        objectColor?: string;
        roomColor?: string;
    };
}) => {
    const {
        showBlockHeaders,
        showRoomDetailsToggle,
        showCombatDetailsToggle,
        usePlainRetroOutput,
        isImmersionMode,
        isImmersionTextAnimationsEnabled,
        isPerformanceMode,
        isClassicMode,
        theme,
    } = useSettingsStore(useShallow(s => ({
        showBlockHeaders: s.showBlockHeaders,
        showRoomDetailsToggle: !s.isRetroMode || s.retroCompactRoomDetails,
        showCombatDetailsToggle: !s.isRetroMode || s.retroCompactCombatMessages,
        usePlainRetroOutput: s.isRetroMode && !s.retroPanelContainers,
        isImmersionMode: s.isImmersionMode,
        isImmersionTextAnimationsEnabled: s.isImmersionTextAnimationsEnabled,
        isPerformanceMode: s.isPerformanceMode || s.isClassicMode,
        isClassicMode: s.isClassicMode,
        theme: s.theme,
    })));
    const collapsedCombat = useMemo(() => getCollapsedCombatTokens(msg), [msg]);
    const displayTokens = (collapsedCombat.isCollapsible && isCombatDetailsCollapsed)
        ? collapsedCombat.collapsedTokens
        : msg.tokens;
    React.useLayoutEffect(() => commandLatency.recordCommit(msg.id), [msg.id]);
    const { gameState, inlineCategories } = useMessageLogRender();
    const scoreReadings = showRetroScore && !usePlainRetroOutput && !msg.isComm && !msg.isRoomName && !msg.isCombat
        ? getRetroScoreReadings(msg.textOnly ?? msg.textRaw)
        : null;
    const scoreVitalsLine = !scoreReadings && msg.type !== 'prompt' && !msg.isComm && !msg.isRoomName && !msg.isCombat
        && isScoreVitalsLine(msg.textOnly || msg.textRaw || '');
    const content = msg.html;
    // TokenRenderer renders token text through React; only HTML-only lines need
    // the DOM sanitizer fallback. Avoid parsing every tokenized line during bursts.
    const hasTokens = (msg.tokens?.length ?? 0) > 0;
    const sanitizedContent = useMemo(() => hasTokens ? '' : sanitizeMumeHtml(content), [content, hasTokens]);
    const accountRippleHtml = isImmersionMode && isImmersionTextAnimationsEnabled && !isPerformanceMode && gameState === 'account' && (!msg.tokens || msg.tokens.length === 0)
        ? wrapHtmlWordsForRipple(sanitizedContent)
        : sanitizedContent;
    const isLoginNamePrompt = /\bby what name do you wish to be known\?/i.test(msg.textRaw || msg.textOnly || '');
    const gearHeaderLocation = getGearHeaderLocation(msg);
    const isStatAffectLine = /^\s*-\s+\S+/.test(msg.textOnly || msg.textRaw || '');
    const statusNotice = (msg.textOnly || msg.textRaw || '').trim().toLowerCase();
    const weatherGlowText = statusNotice.replace(/\s+/g, ' ');
    const isDarkWeatherGlow = [
        'suddenly, a dark and sombre mist invades the sky. despair settles on you!',
        'shrouds of dark clouds roll in above you, blotting out the skies.'
    ].includes(weatherGlowText);
    const statusCondition = /^(?:you are|you begin to feel) (hungry|thirsty)\.$/.exec(statusNotice)?.[1];
    const isHungryNotice = statusNotice === 'you are hungry.';
    const isThirstyNotice = statusNotice === 'you are thirsty.';
    const regenSlowTooltip = isHungryNotice
        ? 'Regeneration of all vitals slowed! Find something to eat quickly.'
        : isThirstyNotice
            ? 'Regeneration of all vitals slowed! Find something to drink quickly.'
            : undefined;
    const entityCountPrompt = isEntityCountPromptMessage(msg);
    const [isRecent] = React.useState(() => Date.now() - msg.timestamp < 3500);
    const itemActionAnimation = getItemActionAnimation(msg.textOnly || msg.textRaw || '');
    const isImpactRumble = isImmersionMode && !isPerformanceMode && isRecent && (msg.isHitImpact || msg.isDamageImpact) && isImmersionTextAnimationsEnabled;
    const impactRowRef = React.useRef<HTMLDivElement>(null);
    const messageRootRef = React.useRef<HTMLDivElement>(null);
    const [magicRippleMessageId, setMagicRippleMessageId] = React.useState<string | null>(null);
    const [redWeatherRippleMessageId, setRedWeatherRippleMessageId] = React.useState<string | null>(null);
    const [itemActionMessageId, setItemActionMessageId] = React.useState<string | null>(null);
    const isMagicRippleActive = magicRippleMessageId === msg.id;
    const isRedWeatherRippleActive = redWeatherRippleMessageId === msg.id;
    const isItemActionActive = itemActionMessageId === msg.id;
    // local state to handle the cleanup of the hit sheen animation
    const [sheenActive, setSheenActive] = React.useState(!!(isImmersionMode && !isPerformanceMode && (msg.isHitImpact || msg.isDamageImpact || msg.isRipMessage) && isImmersionTextAnimationsEnabled));

    React.useEffect(() => {
        if (isImmersionMode && !isPerformanceMode && (msg.isHitImpact || msg.isDamageImpact || msg.isRipMessage) && isImmersionTextAnimationsEnabled) {
            setSheenActive(true);
            const timer = setTimeout(() => {
                setSheenActive(false);
            }, 2000);
            return () => clearTimeout(timer);
        }
        setSheenActive(false);
    }, [isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode, msg.isHitImpact, msg.isDamageImpact, msg.isRipMessage]);

    // The parser tags magic XML lines, spell completions, and action confirmations. These
    // short-lived classes are deliberately keyed by message ID so a virtualized
    // row cannot replay an old effect when it is recycled for another message.
    React.useEffect(() => {
        if (!isImmersionMode || !isImmersionTextAnimationsEnabled || isPerformanceMode || !msg.isMagicRipple || Date.now() - msg.timestamp > 3500) return;
        setMagicRippleMessageId(msg.id);
        const timer = window.setTimeout(() => {
            setMagicRippleMessageId(activeId => activeId === msg.id ? null : activeId);
        }, 2000);
        return () => window.clearTimeout(timer);
    }, [isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode, msg.id, msg.isMagicRipple, msg.timestamp]);

    React.useEffect(() => {
        if (!isImmersionMode || !isImmersionTextAnimationsEnabled || isPerformanceMode || !isDarkWeatherGlow || Date.now() - msg.timestamp > 3500) return;
        setRedWeatherRippleMessageId(msg.id);
        const timer = window.setTimeout(() => {
            setRedWeatherRippleMessageId(activeId => activeId === msg.id ? null : activeId);
        }, 2000);
        return () => window.clearTimeout(timer);
    }, [isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode, isDarkWeatherGlow, msg.id, msg.timestamp]);

    React.useEffect(() => {
        if (!isImmersionMode || !isImmersionTextAnimationsEnabled || isPerformanceMode || !itemActionAnimation || Date.now() - msg.timestamp > 3500) return;
        setItemActionMessageId(msg.id);
        const timer = window.setTimeout(() => {
            setItemActionMessageId(activeId => activeId === msg.id ? null : activeId);
        }, 520);
        return () => window.clearTimeout(timer);
    }, [isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode, itemActionAnimation, msg.id, msg.timestamp]);

    React.useEffect(() => {
        if (!isImpactRumble || !impactRowRef.current) return;
        const rumble = impactRowRef.current.animate([
            { transform: 'translate3d(0, 0, 0)' },
            { transform: 'translate3d(-5px, 1.5px, 0)', offset: 0.18 },
            { transform: 'translate3d(6px, -1.5px, 0)', offset: 0.38 },
            { transform: 'translate3d(-3px, 1px, 0)', offset: 0.58 },
            { transform: 'translate3d(1.5px, 0, 0)', offset: 0.76 },
            { transform: 'translate3d(0, 0, 0)' }
        ], { duration: 360, easing: 'ease-out' });
        return () => rumble.cancel();
    }, [isImpactRumble]);

    React.useLayoutEffect(() => {
        if (viewport.isMobile || !isImmersionMode || !isImmersionTextAnimationsEnabled || isPerformanceMode || !msg.audioSheen || Date.now() - msg.timestamp > 1000 || !messageRootRef.current) return;

        // Server messages and visual rows are not always the same thing: a single incoming
        // line can wrap several times. Reset the sheen delay for every rendered row so each
        // visible line receives its own left-to-right pass.
        const words = Array.from(messageRootRef.current.querySelectorAll<HTMLElement>(
            '.log-text-word, .inline-btn, .comm-action'
        ));
        const wordsPerVisualLine = new Map<number, number>();
        words.forEach(word => {
            const visualLine = Math.round(word.offsetTop);
            const wordIndex = wordsPerVisualLine.get(visualLine) ?? 0;
            wordsPerVisualLine.set(visualLine, wordIndex + 1);
            word.style.setProperty('--sheen-word-delay', `${wordIndex * 20}ms`);
        });
    }, [viewport.isMobile, isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode, msg.audioSheen, msg.id, msg.timestamp]);

    const triggerParley = useCallback((e: React.MouseEvent) => {
        if (!setParley || !triggerHaptic || !playClickSound) return;
        // If an inner inline-btn was clicked, let handleLogClick handle it instead
        const clickedBtn = (e.target as HTMLElement).closest('.inline-btn');
        if (clickedBtn && clickedBtn !== e.currentTarget) return;
        e.stopPropagation();
        const directed = msg.replyCommand === 'tell' || msg.replyCommand === 'whisper';
        setParley({ active: true, command: msg.replyCommand!, target: directed ? (msg.replyTarget ?? null) : null });
        useCommandPanelStore.getState().requestUtilityToggle('chat', true);
        triggerHaptic(20);
        playClickSound();
        focusVisibleCommandInput();


        // Trigger keyboard on mobile
        setTimeout(() => {
            const inputEl = document.querySelector('.input-field') as HTMLTextAreaElement;
            if (inputEl) {
                inputEl.focus();
                const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
                if (isMobile) {
                    const wasReadOnly = inputEl.readOnly;
                    inputEl.readOnly = false;
                    inputEl.focus();
                    setTimeout(() => { inputEl.readOnly = wasReadOnly; }, 100);
                }
            }
        }, 50);
    }, [msg.replyCommand, msg.replyTarget, setParley, triggerHaptic, playClickSound]);

    const showTimestamp = isTimestampEnabled && msg.type !== 'gmcp-event';
    const framedSpectatePrompt = useCompactPrompt && frameSpectatePrompt;
    const observedStatuses = framedSpectatePrompt ? {
        health: msg.promptHPStatus,
        mana: msg.promptManaStatus,
        move: msg.promptMoveStatus
    } : undefined;
    const showInlinePromptModes = msg.type === 'prompt' && !viewport.isMobile && !framedSpectatePrompt && hasInlinePromptModes(msg.textOnly || msg.textRaw || '');
    const compactPrompt = useCompactPrompt && !showInlinePromptModes;
    const promptVitalPercentages = React.useMemo(() => ({
        health: msg.promptHPPercent,
        opponentHealth: msg.promptOpponentHealthPercent ?? undefined,
        bufferHealth: msg.promptBufferHealthPercent ?? undefined,
        mana: msg.promptManaPercent,
        move: msg.promptMovePercent
    }), [msg.promptHPPercent, msg.promptOpponentHealthPercent, msg.promptBufferHealthPercent, msg.promptManaPercent, msg.promptMovePercent]);
    const timestampEl = showTimestamp ? (
        <span className="message-timestamp">{formatTimestamp(msg.timestamp)}</span>
    ) : null;

    const extractRoomDescription = (html: string) => {
        const startIdx = html.indexOf('<div class="room-desc-line">');
        if (startIdx === -1) return '';
        const raw = html.substring(startIdx);
        return raw.replace(/(<div class="room-desc-line">)([\s\S]*?)(<\/div>)/g, (_match, _open, inner, close) => {
            let wIdx = 0;
            const wrappedInner = inner.replace(/(>|^)([^<]+)(<|$)/g, (_m: string, before: string, text: string, after: string) => {
                const words = text.replace(/(\S+)(\s*)/g, (_wm: string, word: string, space: string) => {
                    const span = `<span class="log-text-word" style="--word-idx:${wIdx};">${word}</span>${space}`;
                    wIdx++;
                    return span;
                });
                return `${before}${words}${after}`;
            });
            return `<div class="room-desc-line">${wrappedInner}${close}`;
        });
    };

    const { groupMemberNames } = useTokenHighlight();
    const eventLineColor = !msg.isComm && !msg.isSocial && !msg.isEmpty
        && msg.type !== 'prompt' && msg.type !== 'user' && msg.type !== 'system'
        && !msg.isRoomName && !msg.isRoomBlock
        ? classifyEventLineColor(msg.textOnly || msg.textRaw || '')
        : null;
    const groupmateCombatColor = !eventLineColor && msg.combatSide === 'groupmate'
        && !msg.isMissImpact && !msg.isAvoidDamageImpact
        ? classifyGroupmateCombatLine(msg.textOnly || msg.textRaw || '', msg.tokens, groupMemberNames)
        : null;

    return (
        <div
            ref={messageRootRef}
            data-subdued-action={msg.isSubduedAction || undefined}
            data-audible-notice={isAudibleLogNotice(msg) || undefined}
            data-full-opacity-notice={isFullOpacityNotice(msg) || undefined}
            data-social-action={msg.isSocial || undefined}
            data-movement-event={msg.movementEvent || undefined}
            data-inspection-row={inspectionRow}
            data-gear-inspection={isGearInspection || undefined}
            data-server-compact={msg.serverCompact || undefined}
            data-follows-room-name={followsRoomName || undefined}
            data-follows-user={followsUserCommand || undefined}
            data-follows-empty={followsEmptyLine || undefined}
            className={`message ${msg.type}${msg.isSnoop ? ' is-snoop' : ''}${entityCountPrompt ? ' entity-prompt' : ''}${msg.isRoomName ? ' is-room-name' : ''}${msg.isRoomBlock ? ' is-room-block' : ''}${msg.isRoomBlockStart ? ' room-block-start' : ''}${msg.isRoomBlockEnd ? ' room-block-end' : ''}${msg.isRoomContentsLine ? ' room-contents-line' : ''}${msg.isRoomContentsStart ? ' room-contents-start' : ''}${msg.isRoomBlockStart && msg.terrain ? ` room-terrain-${getRoomTerrainVisualKey(msg.terrain)}` : ''}${msg.isCombatBlockStart ? ' combat-block-start' : ''}${msg.isCommBlockStart ? ' comm-block-start' : ''}${msg.isSocialBlockStart ? ' social-block-start' : ''}${msg.isWeatherBlockStart ? ' weather-block-start' : ''}${msg.isMovementBlockStart ? ' movement-block-start' : ''}${msg.isStatusBlockStart ? ' status-block-start' : ''}${msg.isCombat && inCombat ? ' is-combat' : ''}${msg.isCombat || msg.isHitImpact || msg.isDamageImpact || msg.isMissImpact || msg.isAvoidDamageImpact ? ' is-combat-line' : ''}${msg.isMissImpact || msg.isAvoidDamageImpact ? ' is-combat-miss' : ''}${msg.isHitImpact ? ' is-combat-hit-tag' : ''}${msg.isDamageImpact ? ' is-combat-damage-tag' : ''}${msg.isMissImpact ? ' is-combat-player-miss' : ''}${msg.isAvoidDamageImpact ? ' is-combat-avoid-damage' : ''}${msg.isComm ? ' is-comm' : ''}${msg.isNarrate ? ' is-narrate' : ''}${msg.isEmpty ? ' is-empty' : ''}${msg.isSpacer ? ' is-spacer' : ''}${msg.isBatchEnd ? ' batch-end' : ''}${msg.combatSide ? ` combat-${msg.combatSide}` : ''}${showTimestamp ? ' has-timestamp' : ' no-timestamp'}${msg.isWelcomeBlock ? ' welcome-block' : ''}${msg.isWelcomeTitle ? ' welcome-title' : ''}${isLoginNamePrompt ? ' login-name-prompt' : ''}${isStatAffectLine ? ' stat-affect-line' : ''}${regenSlowTooltip ? ' regen-slow-notice' : ''}${eventLineColor ? ` event-line-${eventLineColor}` : ''}${groupmateCombatColor ? ` event-line-${groupmateCombatColor}` : ''}${!isPerformanceMode && isImmersionMode && msg.audioSheen && Date.now() - msg.timestamp < 1000 ? ' audio-sheen-active' : ''}${!isPerformanceMode && isMagicRippleActive ? ' magic-ripple-active' : ''}${!isPerformanceMode && isRedWeatherRippleActive ? ' red-weather-ripple-active' : ''}${!isPerformanceMode && isItemActionActive && itemActionAnimation ? ` item-action-${itemActionAnimation}` : ''}`}
            data-regeneration-tooltip={regenSlowTooltip}
            title={regenSlowTooltip}
            style={{ 
                '--reveal-delay': `${batchOffset * 15}ms`,
                '--inspection-text-width': inspectionColumns ? `${inspectionColumns}ch` : undefined,
                '--terrain-glow-color': msg.isRoomBlock && !msg.isRoomContentsLine ? getRoomTerrainGlowColor(msg.terrain) : undefined,
                '--room-zone-color': (msg.isRoomName || msg.type === 'room-name') ? getZoneColor(msg.roomZone || '') : undefined,
            } as React.CSSProperties}
        >
            {hintLines ? (
                <div className="content-row">
                    {timestampEl}
                    <ObsidianLogHint lines={hintLines} />
                </div>
            ) : isClassicMode ? (
                <div className="content-row classic-message-text">
                    <span className="message-content">{renderClassicMessage(msg)}</span>
                </div>
            ) : <>
            {showBlockHeaders && msg.isCommBlockStart && (
                <div className="comm-block-header">
                    <MessageSquare size={11} strokeWidth={2.5} />
                    COMMUNICATION
                </div>
            )}
            {showBlockHeaders && msg.isWeatherBlockStart && (msg.type === 'weather' || msg.type === 'gmcp-event') && (
                <div className="weather-block-header">
                    <CloudSun size={11} strokeWidth={2.5} />
                    WEATHER
                </div>
            )}
            {showBlockHeaders && msg.isMovementBlockStart && msg.type === 'movement' && (
                <div className="movement-block-header">
                    <Footprints size={11} strokeWidth={2.5} />
                    MOVEMENT
                </div>
            )}
            {msg.type === 'user' ? (
                <div className="content-row user-command-row" style={{ width: '100%', paddingRight: '8px', alignItems: 'center' }}>
                    {timestampEl}
                    <div className={`user-command-bubble${isAwaitingResponse ? ' awaiting-response' : ''}`}>
                        <span className="message-content user-command-text">
                            <SentCommandText message={msg} />
                        </span>
                    </div>
                    {showPendingSpinner && <BrailleSpinner />}
                </div>
            ) : msg.type === 'snoop-command' ? (
                <div className="snoop-command-bubble">
                    <TokenRenderer tokens={msg.tokens} fallbackHtml={decodeCommandEntities(msg.textRaw || '')} splitFirstWord={true} />
                </div>
            ) : scoreReadings && msg.type !== 'prompt' ? (
                <div className="content-row">
                    {timestampEl}
                    <RetroScoreReadout readings={scoreReadings} />
                </div>
            ) : scoreVitalsLine ? (
                <div className="content-row">
                    {timestampEl}
                    <ScoreVitalsRegenLine tokens={msg.tokens} fallbackHtml={sanitizedContent} />
                </div>
            ) : msg.type === 'prompt' ? (
                <div className={`content-row${useOriginalPrompt ? ' original-prompt-row' : compactPrompt ? ' compact-prompt-row' : ''}`}>
                    {timestampEl}
                    <span className="message-content prompt-text">
                        {useOriginalPrompt
                            ? <TokenRenderer tokens={msg.tokens} fallbackHtml={sanitizedContent} highlightPromptVitals promptVitalPercentages={promptVitalPercentages} />
                            : showInlinePromptModes
                            ? <PromptInlineControls text={msg.textOnly || msg.textRaw || ''} tokens={msg.tokens} promptVitalPercentages={promptVitalPercentages} />
                            : <PromptLineDisplay compact={compactPrompt} frameFallback={framedSpectatePrompt} observedStatuses={observedStatuses} alignCombatVitals={alignCombatVitals} text={msg.textOnly || msg.textRaw || ''} tokens={msg.tokens} fallbackHtml={sanitizedContent} promptVitalPercentages={promptVitalPercentages} opponentName={msg.promptOpponentName} bufferName={msg.promptBufferName} inCombat={inCombat} executeCommand={framedSpectatePrompt ? undefined : executeCommand} triggerHaptic={triggerHaptic} />}
                    </span>
                </div>
            ) : entityCountPrompt ? (
                null
            ) : msg.type === 'movement' ? (() => {
                const movement = getMovementDisplay(msg.textRaw || '');
                return (
                    <div className="content-row">
                        {timestampEl}
                        <span className="message-content">
                            <span className="log-text-word" style={{ '--word-idx': 0 } as any}>You </span>
                            <span className="log-text-word movement-event-verb" style={{ '--word-idx': 1 } as any}>leave </span>
                            <span className="log-text-word" style={{ '--word-idx': 2 } as any}>{movement.label}.</span>
                        </span>
                    </div>
                );
            })() : !usePlainRetroOutput && msg.type === 'practice-skill' && msg.practiceSkill ? (
                <PracticeSkillCard skill={msg.practiceSkill} />
            ) : !usePlainRetroOutput && msg.type === 'practice-header' && msg.practiceHeader ? (
                <PracticeHeaderCard sessionsLeft={msg.practiceHeader.sessionsLeft} />
            ) : !usePlainRetroOutput && msg.type === 'practice-column-header' ? (
                <PracticeColumnHeaderCard sessionsLeft={msg.practiceHeader?.sessionsLeft} />
            ) : !usePlainRetroOutput && msg.type === 'practice-class-header' ? (
                <PracticeClassHeaderCard label={ansiConvert.toHtml(msg.textRaw || '')} />
            ) : ((msg.type === 'comm' || msg.type === 'comm-continue' || msg.isComm)
                && msg.commSender && msg.commAction && msg.commText) ? (
                <div className={`content-row comm-row${msg.type === 'comm-continue' ? ' continuation' : ''}`} data-comm-channel={msg.replyCommand} style={msg.commColor ? ({ '--comm-accent': `var(--retro-comm-accent, ${msg.commColor})` } as React.CSSProperties) : undefined} ref={impactRowRef}>
                    {timestampEl}
                    <div
                        className="message-content comm-content"
                        onClick={triggerParley}
                    >
                        {msg.type !== 'comm-continue' && (
                            <>
                                <span className="comm-sender"><TokenRenderer tokens={msg.commSenderTokens} fallbackHtml={sanitizeMumeHtml(ansiConvert.toHtml(msg.commSender || ''))} preferSettingsEntityColor /></span>
                                <span className="comm-action" style={{ color: 'var(--retro-comm-accent, var(--comm-accent, inherit))' }} dangerouslySetInnerHTML={{ __html: sanitizeMumeHtml(ansiConvert.toHtml(` ${msg.commAction}: `)) }} />
                            </>
                        )}
                        <span
                            className={`comm-text comm-message-highlight${msg.replyCommand === 'tell' ? ' tell-body' : ''}`}
                            title={msg.replyCommand ? (msg.replyTarget ? `Reply to ${msg.replyTarget}` : `Reply on ${msg.replyCommand}`) : undefined}
                        >
                            <span className="comm-message-text" dangerouslySetInnerHTML={{ __html: sanitizeMumeHtml(ansiConvert.toHtml(msg.commText || '')) }} />
                        </span>


                    </div>

                </div>
            ) : (
                <div className="content-row" ref={impactRowRef}>
                    {timestampEl}
                    {msg.isCombat && inCombat ? (
                        <div className="combat-bubble">
                            <div className="message-content hit-sheen-container">
                                <TokenRenderer
                                    tokens={displayTokens}
                                    fallbackHtml={sanitizedContent}
                                    splitFirstWord={true}
                                    disableWordWrap={viewport.isMobile}
                                    highlightLogEmphasis={!msg.isRoomName && !msg.isRoomBlock && !msg.isComm && !msg.isSocial}
                                />
        
                                {showCombatDetailsToggle && collapsedCombat.isCollapsible && !msg.isRoomName && !statusCondition && (
                                    <button
                                        type="button"
                                        className={`room-desc-toggle combat-detail-toggle${isCombatDetailsCollapsed ? ' is-collapsed' : ''}`}
                                        aria-expanded={!isCombatDetailsCollapsed}
                                        aria-label={isCombatDetailsCollapsed ? 'Show combat details' : 'Collapse combat details'}
                                        title={isCombatDetailsCollapsed ? 'Show full combat messages' : 'Hide body-part and damage details'}
                                        onMouseDown={e => {
                                            e.stopPropagation();
                                            const inputEl = document.querySelector('.input-field');
                                            if (inputEl && document.activeElement === inputEl) e.preventDefault();
                                        }}
                                        onPointerDown={e => {
                                            e.stopPropagation();
                                            const inputEl = document.querySelector('.input-field');
                                            if (inputEl && document.activeElement === inputEl) e.preventDefault();
                                        }}
                                        onClick={e => {
                                            e.stopPropagation();
                                            onToggleCombatDetails?.();
                                        }}
                                    >
                                        {isCombatDetailsCollapsed
                                            ? <ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />
                                            : <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />}
                                    </button>
                                )}
                                <ResourceGainBadge gain={msg.resourceGain} />
                                {msg.isHitImpact && sheenActive && !isPerformanceMode && (
                                    <div className="hit-sheen-overlay" aria-hidden="true">
                                        <TokenRenderer tokens={displayTokens} fallbackHtml={sanitizedContent} splitFirstWord={true} />
                                    </div>
                                )}
                                {msg.isDamageImpact && sheenActive && !isPerformanceMode && (
                                    <div className="damage-sheen-overlay" aria-hidden="true">
                                        <TokenRenderer tokens={displayTokens} fallbackHtml={sanitizedContent} splitFirstWord={true} />
                                    </div>
                                )}
                                {msg.isRipMessage && sheenActive && !isPerformanceMode && (
                                    <div className="rip-sheen-overlay" aria-hidden="true">
                                        <TokenRenderer tokens={displayTokens} fallbackHtml={sanitizedContent} splitFirstWord={true} />
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="message-content hit-sheen-container">
                                {msg.isRoomName ? <RoomTitleBadge msg={msg} roomColor={colors?.roomColor}
                                    hasRoomDetails={roomHasContents || Boolean(roomDescriptionPreview) || hasMergedRoomDescription(msg.html)}
                                    showRoomDetailsToggle={showRoomDetailsToggle} isDescriptionCollapsed={isDescriptionCollapsed}
                                    onToggleRoomDescription={onToggleRoomDescription} />
                                : statusCondition ? (
                                    <>
                                        <span>{statusNotice.startsWith('you begin') ? 'You begin to feel ' : 'You are '}</span>
                                        <span className="regen-slow-word">{statusCondition}</span>
                                        <span>.</span>
                                    </>
                                ) : (
                                    <>
                                    <TokenRenderer
                                        tokens={displayTokens}
                                        fallbackHtml={accountRippleHtml}
                                        splitFirstWord={true}
                                        disableWordWrap={viewport.isMobile}
                                        disableRoomInline={false}
                                        isRoomContentsLine={msg.isRoomContentsLine}
                                        highlightLogEmphasis={!msg.isRoomName && !msg.isRoomBlock && !msg.isComm && !msg.isSocial}
                                    />
                                    {gearHeaderLocation && <GearSelectAllInline location={gearHeaderLocation} />}
                                    <ContainerSelectAllInline header={(msg.textOnly || msg.textRaw || '').replace(/[\u001b\x1b]\[[0-9;]*[a-zA-Z]/g, '').trim()} id={String(msg.id)} />
                                    </>
                                )}
                                {showCombatDetailsToggle && collapsedCombat.isCollapsible && !msg.isRoomName && !statusCondition && (
                                    <button
                                        type="button"
                                        className={`room-desc-toggle combat-detail-toggle${isCombatDetailsCollapsed ? ' is-collapsed' : ''}`}
                                        aria-expanded={!isCombatDetailsCollapsed}
                                        aria-label={isCombatDetailsCollapsed ? 'Show combat details' : 'Collapse combat details'}
                                        title={isCombatDetailsCollapsed ? 'Show full combat messages' : 'Hide body-part and damage details'}
                                        onMouseDown={e => {
                                            e.stopPropagation();
                                            const inputEl = document.querySelector('.input-field');
                                            if (inputEl && document.activeElement === inputEl) e.preventDefault();
                                        }}
                                        onPointerDown={e => {
                                            e.stopPropagation();
                                            const inputEl = document.querySelector('.input-field');
                                            if (inputEl && document.activeElement === inputEl) e.preventDefault();
                                        }}
                                        onClick={e => {
                                            e.stopPropagation();
                                            onToggleCombatDetails?.();
                                        }}
                                    >
                                        {isCombatDetailsCollapsed
                                            ? <ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />
                                            : <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />}
                                    </button>
                                )}
                                <ResourceGainBadge gain={msg.resourceGain} />
                                {msg.isHitImpact && sheenActive && !isPerformanceMode && (
                                    <div className="hit-sheen-overlay" aria-hidden="true">
                                        <TokenRenderer
                                            tokens={displayTokens}
                                            fallbackHtml={msg.isRoomName && msg.tokens ? undefined : sanitizedContent}
                                            splitFirstWord={msg.isRoomName ? false : true}
                                            disableRoomInline={msg.isRoomName}
                                            isRoomContentsLine={msg.isRoomContentsLine}
                                        highlightLogEmphasis={!msg.isRoomName && !msg.isRoomBlock && !msg.isComm && !msg.isSocial}
                                    />
                
                                    </div>
                                )}
                                {msg.isDamageImpact && sheenActive && !isPerformanceMode && (
                                    <div className="damage-sheen-overlay" aria-hidden="true">
                                        <TokenRenderer tokens={displayTokens} fallbackHtml={msg.isRoomName && msg.tokens ? undefined : sanitizedContent} splitFirstWord={msg.isRoomName ? false : true} disableRoomInline={msg.isRoomName} isRoomContentsLine={msg.isRoomContentsLine} />
                                    </div>
                                )}
                                {msg.isRipMessage && sheenActive && !isPerformanceMode && (
                                    <div className="rip-sheen-overlay" aria-hidden="true">
                                    <TokenRenderer tokens={msg.tokens} fallbackHtml={msg.isRoomName && msg.tokens ? undefined : sanitizedContent} splitFirstWord={msg.isRoomName ? false : true} disableRoomInline={msg.isRoomName} isRoomContentsLine={msg.isRoomContentsLine} />
                                    </div>
                                )}
                                {msg.isRoomName && isDescriptionCollapsed && roomDescriptionPreview && (
                                    <div
                                        role="button"
                                        tabIndex={0}
                                        className="room-description-preview"
                                        aria-label="Show room descriptions"
                                        title="Click to show full room descriptions"
                                        onMouseDown={e => e.stopPropagation()}
                                        onPointerDown={e => e.stopPropagation()}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                onToggleRoomDescription?.();
                                            }
                                        }}
                                        onClick={e => {
                                            e.stopPropagation();
                                            onToggleRoomDescription?.();
                                        }}
                                    >
                                        {roomDescriptionPreview}
                                    </div>
                                )}
                                {msg.isRoomName && !isDescriptionCollapsed && hasMergedRoomDescription(msg.html) && (
                                    <div 
                                        className="room-description-merged" 
                                        dangerouslySetInnerHTML={{ __html: extractRoomDescription(msg.html) }}
                                    />
            
                                )}
                            </div>
        
                        </>
                    )}
                </div>
            )}
            </>}
            {showCurrentRoomNote && msg.isRoomBlockEnd && (
                <CurrentRoomMapNote />
            )}
        </div>
    );
});

const MessageLog: React.FC<MessageLogProps> = ({
    onLogClick,
    onMouseUp,
    onPointerDown,
    onPointerUp,
    onDragStart,
    onDragEnd,
    onWheel
}) => {
    const {
        inCombat, viewport, executeCommand, setParley, triggerHaptic,
        playClickSound, isTimestampEnabled, isNewbieMode,
        showSpectatePromptInLog, sessionMode, accountState
    } = useMessageLogShell();
    const isSpectateMode = useModeStore(s => s.isSpectating);
    const activeView = useModeStore(s => s.activeView);
    const retroMode = useSettingsStore(state => state.isRetroMode);
    const stickyRoomName = useSettingsStore(state => state.retroStickyRoomName);
    const currentRoomDescription = useRoomStore(state => stickyRoomName ? state.roomDesc : '');
    const currentRoomName = useRoomStore(state => stickyRoomName ? state.roomName : '');
    const collapseRoomDescriptions = useSettingsStore(state => state.isRetroMode
        ? state.retroCollapseRoomDescriptions
        : state.collapseRoomDescriptions);
    const collapseRoomDescriptionsRef = useRef(collapseRoomDescriptions);
    collapseRoomDescriptionsRef.current = collapseRoomDescriptions;
    const collapseCombatDetails = useSettingsStore(state => state.isRetroMode
        ? state.retroCollapseCombatDetails
        : state.collapseCombatDetails);
    const handleToggleCombatDetails = useCallback(() => {
        const settings = useSettingsStore.getState();
        if (settings.isRetroMode) settings.setRetroCollapseCombatDetails(!settings.retroCollapseCombatDetails);
        else settings.setCollapseCombatDetails(!settings.collapseCombatDetails);
    }, []);
    const handleToggleRoomDescription = useCallback(() => {
        const settings = useSettingsStore.getState();
        if (settings.isRetroMode) settings.setRetroCollapseRoomDescriptions(!settings.retroCollapseRoomDescriptions);
        else settings.setCollapseRoomDescriptions(!settings.collapseRoomDescriptions);
    }, []);
    const { isShaperOpen, replayer, spectateBuffer } = useMessageLogPlayback();
    const userMessages = useMessageStore(s => s.user);
    const retainedRoomHeading = useMessageStore(s => s.latestUserRoomHeading);
    const spectateMessages = useMessageStore(s => s.spectate);
    const messages = (isSpectateMode && activeView === 'target') ? spectateMessages : userMessages;
    // NOTE: MessageLog intentionally does NOT subscribe to vitals (target/opponent) or the
    // input field. Target highlighting is handled inside TokenRenderer via TokenHighlightContext,
    // and the input box is independent — subscribing here forced a full virtual-list re-map on
    // every prompt tick and every keystroke.
    const { scrollContainerRef, messagesEndRef, scrollToBottom, isLockedToBottomRef } = viewport;

    // Highlight the selected character line in the log via a dynamic <style> rule.
    const selectedCharName = accountState?.selectedCharacter?.name ?? null;
    useEffect(() => {
        const id = 'account-char-select-style';
        let styleEl = document.getElementById(id) as HTMLStyleElement | null;
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = id;
            document.head.appendChild(styleEl);
        }
        styleEl.textContent = selectedCharName
            ? `.account-char-name[data-context="${CSS.escape(selectedCharName)}"] { border-left: 1.5px solid var(--accent, #b48230); border-top-left-radius: 0 !important; border-bottom-left-radius: 0 !important; background: rgba(var(--accent-rgb, 180, 130, 60), 0.16) !important; padding-left: 6px; }`
            : '';
        return () => { if (styleEl) styleEl.textContent = ''; };
    }, [selectedCharName]);

    // Highlight the selected menu command line in the log via a dynamic <style> rule.
    const selectedMenuCommand = accountState?.selectedMenuCommand ?? null;
    useEffect(() => {
        const id = 'account-menu-cmd-style';
        let styleEl = document.getElementById(id) as HTMLStyleElement | null;
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = id;
            document.head.appendChild(styleEl);
        }
        styleEl.textContent = selectedMenuCommand
            ? `.account-menu-cmd[data-context="${CSS.escape(selectedMenuCommand)}"] { border-left: 1.5px solid var(--accent, #b48230); border-top-left-radius: 0 !important; border-bottom-left-radius: 0 !important; background: rgba(var(--accent-rgb, 180, 130, 60), 0.16) !important; color: #fff; padding-left: 6px; }`
            : '';
        return () => { if (styleEl) styleEl.textContent = ''; };
    }, [selectedMenuCommand]);

    const {
        targetColor, playerColor, enemyColor, neutralColor, npcColor, objectColor, roomColor,
        keepLogTextOnOneLine,
        isObsidianMode, theme,
        showBlockHeaders, isTextRevealEnabled,
        isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode
    } = useSettingsStore(useShallow(s => ({
        targetColor: s.targetColor,
        playerColor: s.playerColor,
        enemyColor: s.enemyColor,
        neutralColor: s.neutralColor,
        npcColor: s.npcColor,
        objectColor: s.objectColor,
        roomColor: s.roomColor,
        keepLogTextOnOneLine: s.keepLogTextOnOneLine,
        isObsidianMode: s.isObsidianMode,
        theme: s.theme,
        showBlockHeaders: s.showBlockHeaders,
        isTextRevealEnabled: s.isTextRevealEnabled,
        isImmersionMode: s.isImmersionMode,
        isImmersionTextAnimationsEnabled: s.isImmersionTextAnimationsEnabled,
        isPerformanceMode: s.isPerformanceMode,
    })));
    const keepOnlyLatestPrompt = useSettingsStore(state => state.isRetroMode
        ? state.retroKeepOnlyLatestPrompt
        : state.keepOnlyLatestPrompt);
    const useEnhancedPrompt = useSettingsStore(state => state.isRetroMode
        ? state.retroUseEnhancedPrompt
        : state.useEnhancedPrompt);
    const showObsidianHints = isObsidianMode && theme !== 'light';
    const alignCombatVitals = viewport.isMobile && showObsidianHints;

    const colors = useMemo(() => ({
        targetColor, playerColor, enemyColor, neutralColor, npcColor, objectColor, roomColor
    }), [targetColor, playerColor, enemyColor, neutralColor, npcColor, objectColor, roomColor]);

    // --- Replay Mode Mapping ---
    // rx entries: pre-processed message objects { type, text, html, tokens, ... } from useMessageLog
    // ui entries: user commands { event: 'executeCommand', cmd }
    // useTelnet also writes rx entries as { length: N } (junk) — these are skipped
    const replayMessages = useMemo(() => {
        if (!replayer.log) return [];

        const results: Message[] = [];

        replayer.log.log.forEach((entry: any, idx: number) => {
            const typ = entry.typ ?? entry.type;
            const data = entry.d ?? entry.data;
            const ts = entry.t ?? entry.timestamp ?? 0;

            if (typ === 'rx') {
                // Pre-processed message object recorded by useMessageLog
                if (data && typeof data === 'object' && typeof data.text === 'string') {
                    // User commands are recorded twice: once as rx (from addMessage) and once as ui
                    // (from executeCommand). Skip rx entries to avoid duplicates.
                    if (data.type === 'user') return;
                    results.push({
                        id: data.mid || `replay-rx-${idx}`,
                        type: (data.type || 'game') as any,
                        textRaw: data.text,
                        html: data.html || data.text,
                        tokens: data.tokens,
                        timestamp: ts,
                        isRoomName: data.isRoomName,
                        isXmlRoomName: data.isXmlRoomName,
                        roomZone: data.roomZone,
                        isCombat: data.isCombat,
                        isComm: data.isComm,
                        isSocial: data.isSocial,
                        isNarrate: data.isNarrate,
                        commSender: data.commSender,
                        commAction: data.commAction,
                        commText: data.commText,
                        commColor: data.commColor,
                        resourceGain: data.resourceGain,
                    });
                }
                // { length: N } entries from useTelnet are silently skipped
            } else if (typ === 'ui') {
                // User command: { event: 'executeCommand', cmd }
                if (data?.event === 'executeCommand' && typeof data.cmd === 'string') {
                    const cmd: string = data.cmd;
                    const lower = cmd.toLowerCase();
                    if (!lower.includes('change width') && !lower.includes('change length') &&
                        !lower.includes('cha wid') && !lower.includes('cha len')) {
                        results.push({
                            id: `replay-ui-${idx}`,
                            type: 'user' as any,
                            textRaw: cmd,
                            html: cmd,
                            timestamp: ts,
                        });
                    }
                }
            }
            // gmcp, sys, flag, tx: not rendered
        });

        return results;
    }, [replayer.log]);



    const dockSpectatePrompt = useEnhancedPrompt && retroMode && theme !== 'light' && sessionMode === 'live' &&
        isSpectateMode && activeView === 'target' && showSpectatePromptInLog;
    const baseDisplayMessages = useMemo(() => {
        const cleaned: Message[] = [];
        if (sessionMode === 'replay') {
            // Filter replay messages to only show what has been "played" according to currentTime.
            const now = replayer.state.currentTime;
            let low = 0;
            let high = replayMessages.length;
            while (low < high) {
                const mid = (low + high) >>> 1;
                if (replayMessages[mid].timestamp <= now) low = mid + 1;
                else high = mid;
            }
            for (let i = 0; i < low; i++) {
                const message = replayMessages[i];
                if (!isEntityCountPromptMessage(message)) cleaned.push(message);
            }
        } else {
            const filterSpectateDvr = isSpectateMode && activeView === 'target' && !spectateBuffer.isLive;
            const cutoff = spectateBuffer.displayCutoff;
            for (let i = 0; i < messages.length; i++) {
                const message = messages[i];
                if (message.type === 'prompt' && message.isSnoop && !showSpectatePromptInLog) continue;
                if (filterSpectateDvr && message.timestamp > cutoff) continue;
                if (isEntityCountPromptMessage(message)) continue;
                cleaned.push(message);
            }
        }

        if (!keepOnlyLatestPrompt && !dockSpectatePrompt) return cleaned;
        let lastPromptIndex = -1;
        if (dockSpectatePrompt) {
            lastPromptIndex = getLatestSpectatePromptIndex(cleaned);
        } else {
            for (let i = cleaned.length - 1; i >= 0; i--) {
                if (cleaned[i].type === 'prompt') { lastPromptIndex = i; break; }
            }
        }
        if (lastPromptIndex < 0) return cleaned;
        const latestPrompt = cleaned[lastPromptIndex];
        const log: Message[] = [];
        for (let i = 0; i < cleaned.length; i++) {
            const message = cleaned[i];
            if (keepOnlyLatestPrompt ? message.type !== 'prompt' : i !== lastPromptIndex) {
                log.push(message);
            }
        }
        log.push(latestPrompt);
        return log;
    }, [messages, replayMessages, sessionMode, showSpectatePromptInLog, replayer.state.currentTime, isSpectateMode, activeView, spectateBuffer.isLive, spectateBuffer.displayCutoff, keepOnlyLatestPrompt, dockSpectatePrompt]);

    const numberedMessages = useMemo(() => numberLogObjects(baseDisplayMessages), [baseDisplayMessages]);
    const { visibleMessages, roomDescriptionPreviews, roomsWithContents } = useMemo(
        () => buildCollapsibleRoomDisplay(numberedMessages, collapseRoomDescriptions, retroMode),
        [numberedMessages, collapseRoomDescriptions, retroMode]
    );
    const { visibleMessages: messagesWithHints, hintsById } = useMemo(
        () => showObsidianHints ? groupObsidianLogHints(visibleMessages) : { visibleMessages, hintsById: undefined },
        [visibleMessages, showObsidianHints]
    );
    const hintsByIdRef = useRef(hintsById);
    hintsByIdRef.current = hintsById;
    const inspectionPanelsEnabled = useSettingsStore(state => state.isRetroMode && !state.isClassicMode);
    const inspection = useMemo(
        () => inspectionPanelsEnabled && isObsidianMode && theme !== 'light' ? buildLogInspectionDisplay(messagesWithHints) : undefined,
        [messagesWithHints, inspectionPanelsEnabled, isObsidianMode, theme]
    );
    const liveDisplayMessages = inspection?.visibleMessages ?? messagesWithHints;
    const [isReadingHistory, setIsReadingHistory] = React.useState(false);
    const frozenHistory = useRef<typeof liveDisplayMessages | null>(null);
    if (!isReadingHistory) frozenHistory.current = null;
    else if (!frozenHistory.current) frozenHistory.current = liveDisplayMessages;
    const displayMessages = frozenHistory.current ?? liveDisplayMessages;
    const recentLogColors = useMemo(
        () => retroMode && sessionMode === 'live' ? getRecentLogColors(displayMessages, messages) : undefined,
        [displayMessages, messages, retroMode, sessionMode]
    );

    const roomNoteEndIndex = useMemo(() => {
        if (sessionMode === 'replay' || isSpectateMode) return -1;
        for (let i = displayMessages.length - 1; i >= 0; i--) {
            if (displayMessages[i].isRoomBlockEnd) return i;
        }
        return -1;
    }, [displayMessages, sessionMode, isSpectateMode]);

    const awaitingResponseUser = useMemo(() => {
        if (sessionMode !== 'live' || isSpectateMode) return null;
        for (let i = messages.length - 1; i >= 0; i--) {
            const message = messages[i];
            if (message.type === 'user') return message;
            if (message.type === 'snoop-command' || message.isSnoop) continue;
            return null;
        }
        return null;
    }, [messages, sessionMode, isSpectateMode]);
    const awaitingResponseUserId = awaitingResponseUser?.id ?? null;

    const [pendingIndicatorUserId, setPendingIndicatorUserId] = React.useState<string | null>(null);
    useEffect(() => {
        const canShowPendingIndicator = isImmersionMode && isImmersionTextAnimationsEnabled && !isPerformanceMode && !viewport.isMobile;
        if (!canShowPendingIndicator || !awaitingResponseUser || Date.now() - awaitingResponseUser.timestamp > 6000) {
            setPendingIndicatorUserId(null);
            return;
        }
        setPendingIndicatorUserId(awaitingResponseUser.id);
        const remaining = Math.max(0, 6000 - (Date.now() - awaitingResponseUser.timestamp));
        const timer = window.setTimeout(() => {
            setPendingIndicatorUserId(activeId => activeId === awaitingResponseUser.id ? null : activeId);
        }, remaining);
        return () => window.clearTimeout(timer);
    }, [awaitingResponseUser, isImmersionMode, isImmersionTextAnimationsEnabled, isPerformanceMode, viewport.isMobile]);
    const showPendingCommandIndicator = Boolean(pendingIndicatorUserId && pendingIndicatorUserId === awaitingResponseUserId);

    useEffect(() => {
        if (showPendingCommandIndicator && !isReadingHistory && isLockedToBottomRef.current) {
            scrollToBottom();
        }
    }, [showPendingCommandIndicator, isReadingHistory, isLockedToBottomRef, scrollToBottom]);

    const handlePointerDownInternal = useCallback((e: React.PointerEvent) => {
        if (onPointerDown) onPointerDown(e);
    }, [onPointerDown]);

    const handlePointerUpInternal = useCallback((e: React.PointerEvent) => {
        if (onPointerUp) onPointerUp(e);
        if (onMouseUp) onMouseUp(e as any);
    }, [onPointerUp, onMouseUp]);

    const isUserScrollingRef = React.useRef(false);
    const stickyRoomEnabled = stickyRoomName && inspectionPanelsEnabled && isObsidianMode && theme !== 'light'
        && sessionMode === 'live' && !(isSpectateMode && activeView === 'target') && !isReadingHistory
        && (!accountState || accountState.stage === 'none');
    const stickyRoomCandidate = useMemo(() => {
        if (!stickyRoomEnabled) return null;
        const index = getLatestRoomHeadingIndex(displayMessages);
        const message = index >= 0 ? displayMessages[index] : (displayMessages.length ? retainedRoomHeading : null);
        return message ? { message, index, descriptionEndIndex: getRoomDescriptionEndIndex(displayMessages, index) } : null;
    }, [displayMessages, retainedRoomHeading, stickyRoomEnabled]);
    const liveLogRef = useRef<HTMLDivElement>(null);
    const {
        layoutRef,
        paneHeightPercent,
        isResizing: isResizingLivePane,
        onPointerDown: onLivePaneResizePointerDown,
        onPointerMove: onLivePaneResizePointerMove,
        onPointerUp: onLivePaneResizePointerUp,
        onPointerCancel: onLivePaneResizePointerCancel,
        onKeyDown: onLivePaneResizeKeyDown,
    } = useLiveLogPaneResize();
    const userScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastScrollTopRef = useRef(0);
    const lastUserScrollIntentAtRef = useRef(0);
    const isScrollbarDraggingRef = useRef(false);

    const handleScroll = useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        if (viewport.isAutoScrollingRef.current) {
            lastScrollTopRef.current = container.scrollTop;
            return;
        }

        const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 40;
        const isScrollingUp = container.scrollTop < lastScrollTopRef.current;
        const isScrollingDown = container.scrollTop > lastScrollTopRef.current;
        const hasUserScrollIntent = isScrollbarDraggingRef.current
            || (Date.now() - lastUserScrollIntentAtRef.current < 400);

        lastScrollTopRef.current = container.scrollTop;

        // Ignore browser/virtualizer layout-induced scrollTop clamps during rapid output
        // (e.g. spamming `look`) when the user has not initiated any scroll gesture.
        if (viewport.isLockedToBottomRef.current && !isNearBottom && !hasUserScrollIntent) {
            viewport.scrollToBottom(true, true, 'ClampRecover');
            return;
        }

        isUserScrollingRef.current = true;
        // Flag active scrolling so the atmosphere overlays can step aside (see environment.css).
        document.body.classList.add('ui-scrolling');
        if (userScrollTimerRef.current) clearTimeout(userScrollTimerRef.current);
        userScrollTimerRef.current = setTimeout(() => {
            isUserScrollingRef.current = false;
            document.body.classList.remove('ui-scrolling');
        }, 150);

        // Only update lock state if we aren't currently auto-scrolling
        if (viewport.isLockedToBottomRef.current !== isNearBottom) {
            // If we are scrolling UP and move away from bottom, unlock.
            // If we are scrolling DOWN and hit the threshold, relock.
            if (viewport.isLockedToBottomRef.current && isScrollingUp && hasUserScrollIntent) {
                viewport.isLockedToBottomRef.current = isNearBottom;
            } else if (!viewport.isLockedToBottomRef.current && isScrollingDown && isNearBottom && hasUserScrollIntent) {
                viewport.isLockedToBottomRef.current = true;
                setIsReadingHistory(false);
                requestAnimationFrame(() => viewport.scrollToBottom(true, true, 'ScrollReturnToLive'));
                return;
            }
        }
        setIsReadingHistory(!viewport.isLockedToBottomRef.current);

    }, [viewport, scrollContainerRef]);

    const returnToLive = useCallback(() => {
        viewport.isLockedToBottomRef.current = true;
        setIsReadingHistory(false);
        requestAnimationFrame(() => viewport.scrollToBottom(true, true, 'ReturnToLive'));
    }, [viewport]);

    const pauseForHistory = useCallback(() => {
        if (!viewport.isLockedToBottomRef.current) return;
        viewport.isLockedToBottomRef.current = false;
        setIsReadingHistory(true);
    }, [viewport]);

    const onWheelRef = useRef(onWheel);
    useEffect(() => { onWheelRef.current = onWheel; }, [onWheel]);

    // Safety: clear the scroll flag if the log unmounts mid-scroll so the atmosphere
    // overlays can't get stuck hidden.
    useEffect(() => () => { document.body.classList.remove('ui-scrolling'); }, []);

    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const handleWheelInternal = (e: WheelEvent) => {
            // Manually drive the scroll so wheel works regardless of what the
            // wheel target is (text node, span, etc). Browser's native
            // scroll-chain occasionally fails to reach this container from
            // deeply-nested text nodes in the virtualizer.
            if (e.ctrlKey) return; // let browser handle zoom
            lastUserScrollIntentAtRef.current = Date.now();
            if (e.deltaY < 0) pauseForHistory();
            e.preventDefault();
            container.scrollTop += e.deltaY;

            if (onWheelRef.current) onWheelRef.current(e as any);
            
            // Only unlock if we are explicitly wheeling UP. 
            // Wheeling down should maintain the lock if near bottom.
        };

        let touchStartY: number | null = null;
        const markTouchStart = (event: TouchEvent) => {
            lastUserScrollIntentAtRef.current = Date.now();
            touchStartY = event.touches.length === 1 ? event.touches[0].clientY : null;
        };
        const markTouchMove = (event: TouchEvent) => {
            lastUserScrollIntentAtRef.current = Date.now();
            if (touchStartY !== null && event.touches.length === 1 && event.touches[0].clientY - touchStartY > 10) {
                pauseForHistory();
                touchStartY = null;
            }
        };
        const clearTouch = () => { touchStartY = null; };
        const handlePointerDown = (e: PointerEvent) => {
            if (e.pointerType === 'touch') { lastUserScrollIntentAtRef.current = Date.now(); return; }
            if (e.target === container) {
                isScrollbarDraggingRef.current = true;
                lastUserScrollIntentAtRef.current = Date.now();
            }
        };
        const handlePointerEnd = () => {
            if (isScrollbarDraggingRef.current) {
                isScrollbarDraggingRef.current = false;
                lastUserScrollIntentAtRef.current = Date.now();
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'PageUp' || e.key === 'ArrowUp' || e.key === 'Home') {
                lastUserScrollIntentAtRef.current = Date.now();
                pauseForHistory();
            }
        };

        container.addEventListener('wheel', handleWheelInternal, { passive: false });
        container.addEventListener('touchstart', markTouchStart, { passive: true });
        container.addEventListener('touchmove', markTouchMove, { passive: true });
        container.addEventListener('touchend', clearTouch, { passive: true });
        container.addEventListener('touchcancel', clearTouch, { passive: true });
        container.addEventListener('pointerdown', handlePointerDown, { passive: true });
        container.addEventListener('keydown', handleKeyDown);
        window.addEventListener('pointerup', handlePointerEnd, { passive: true });
        window.addEventListener('pointercancel', handlePointerEnd, { passive: true });
        return () => {
            container.removeEventListener('wheel', handleWheelInternal);
            container.removeEventListener('touchstart', markTouchStart);
            container.removeEventListener('touchmove', markTouchMove);
            container.removeEventListener('touchend', clearTouch);
            container.removeEventListener('touchcancel', clearTouch);
            container.removeEventListener('pointerdown', handlePointerDown);
            container.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('pointerup', handlePointerEnd);
            window.removeEventListener('pointercancel', handlePointerEnd);
        };
    }, [scrollContainerRef, viewport, pauseForHistory]);

    const [selectionRange, setSelectionRange] = React.useState<{ start: number; end: number } | null>(null);

    useEffect(() => {
        const handleSelectionChange = () => {
            const selection = window.getSelection();
            const logElement = scrollContainerRef.current;
            const selectionInLog = !!selection && !selection.isCollapsed && selection.toString().length > 0 && !!logElement && (
                (!!selection.anchorNode && logElement.contains(selection.anchorNode)) ||
                (!!selection.focusNode && logElement.contains(selection.focusNode))
            );
            logElement?.classList.toggle('is-text-selecting', selectionInLog);

            if (!selection || selection.isCollapsed || selection.toString().length === 0) {
                setSelectionRange(null);
                return;
            }
            let anchorIndex = -1;
            let focusIndex = -1;

            let node: Node | null = selection.anchorNode;
            while (node && node !== document.body) {
                if (node instanceof HTMLElement && node.hasAttribute('data-index')) {
                    anchorIndex = parseInt(node.getAttribute('data-index') || '-1', 10);
                    break;
                }
                node = node.parentNode;
            }

            node = selection.focusNode;
            while (node && node !== document.body) {
                if (node instanceof HTMLElement && node.hasAttribute('data-index')) {
                    focusIndex = parseInt(node.getAttribute('data-index') || '-1', 10);
                    break;
                }
                node = node.parentNode;
            }

            if (anchorIndex !== -1 && focusIndex !== -1) {
                setSelectionRange({
                    start: Math.min(anchorIndex, focusIndex),
                    end: Math.max(anchorIndex, focusIndex)
                });
            } else {
                setSelectionRange(null);
            }
        };
        document.addEventListener('selectionchange', handleSelectionChange);
        return () => {
            document.removeEventListener('selectionchange', handleSelectionChange);
            scrollContainerRef.current?.classList.remove('is-text-selecting');
        };
    }, [scrollContainerRef]);

    const messagesRef = React.useRef(displayMessages);
    messagesRef.current = displayMessages;

    // Keep the latest prompt outside the virtual range so bursts of output cannot unmount it.
    const tailMessage = liveDisplayMessages[liveDisplayMessages.length - 1];
    const latestPrompt = (keepOnlyLatestPrompt || dockSpectatePrompt) && tailMessage?.type === 'prompt' ? tailMessage : undefined;
    const keepRetroPromptDocked = useEnhancedPrompt && inspectionPanelsEnabled && isObsidianMode && theme !== 'light';
    const hasLatestPrompt = latestPrompt !== undefined;
    const dockedPrompt = !isReadingHistory || keepRetroPromptDocked ? latestPrompt : undefined;
    const hasDockedPrompt = dockedPrompt !== undefined;
    const latestPromptKey = sessionMode === 'replay' ? 'latest-prompt-replay'
        : messages === spectateMessages ? 'latest-prompt-spectate' : 'latest-prompt-player';
    const latestPromptRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const prompt = latestPromptRef.current;
        if (!hasDockedPrompt || !prompt) return;
        const observer = new ResizeObserver(() => {
            if (isLockedToBottomRef.current) scrollToBottom(true, true, 'LatestPromptResize');
        });
        observer.observe(prompt);
        return () => observer.disconnect();
    }, [hasDockedPrompt, latestPromptKey, isLockedToBottomRef, scrollToBottom]);

    const rangeExtractor = useCallback((range: any) => {
        const defaultIndices = defaultRangeExtractor(range);
        if (!selectionRange) return defaultIndices;
        
        const extraIndices = [];
        for (let i = selectionRange.start; i <= selectionRange.end && i < range.count; i++) {
            extraIndices.push(i);
        }
        
        return Array.from(new Set([...defaultIndices, ...extraIndices])).sort((a, b) => a - b);
    }, [selectionRange]);

    const virtualizer = useVirtualizer({
        count: displayMessages.length - Number(displayMessages.at(-1)?.type === 'prompt' && (keepOnlyLatestPrompt || dockSpectatePrompt)),
        getScrollElement: () => scrollContainerRef.current,
        // The capped mobile log shifts IDs even when its length stays unchanged.
        // Refresh index mappings while preserving measured sizes by message ID.
        getItemKey: useCallback((index: number) => displayMessages[index]?.id || index, [displayMessages]),
        measureElement: (row, entry, instance) => {
            const index = instance.indexFromElement(row);
            if (entry) {
                const previous = instance.measurementsCache[index]?.size;
                const measured = entry.borderBoxSize?.[0]?.blockSize ?? measureElement(row, entry, instance);
                if (entry) recordLogRowDrift(previous, measured);
                return measured;
            }
            // The mount ref registers the row with ResizeObserver. Keep its
            // current size until delivery instead of forcing layout in commit.
            return instance.measurementsCache[index]?.size ?? instance.options.estimateSize(index);
        },
        estimateSize: useCallback((index: number) => {
            // Read from ref, not reactive state — avoids blowing the virtualizer's
            // size cache (and causing every visible item to re-estimate) on each
            // new message arrival.
            const msg = messagesRef.current[index];
            if (!msg) return 24;
            const hintLines = hintsByIdRef.current?.get(msg.id);
            if (hintLines) {
                const columns = Math.max(1, (viewport.columns || 80) - 4);
                const bodyRows = hintLines.reduce((rows, line) => rows + Math.ceil(line.length / columns), 0);
                return Math.round(viewport.logFontSizePx * (1 + bodyRows * 1.4)) + 14;
            }
            const isComm = msg.type === 'comm' || msg.isComm;
            if (isComm && msg.commSender) {
                // Comm bubbles are narrower than the full column width (~60%).
                // Use text length to estimate line count so tall bubbles don't
                // get placed too close to the item below them.
                const bubbleCols = Math.floor((viewport.columns || 80) * 0.6);
                const lineCount = Math.max(1, Math.ceil((msg.commText || '').length / bubbleCols));
                return 46 + lineCount * 22;
            }
            if (msg.type === 'practice-skill') return 84;
            if (msg.type === 'practice-header') return 52;
            if (msg.type === 'practice-class-header') return 32;
            if (msg.type === 'practice-column-header') return 80;
            if (msg.type === 'movement') return showBlockHeaders && msg.isMovementBlockStart ? 64 : 36;
            if (msg.type === 'prompt') {
                // The raw prompt is now a compact final log line, not the old
                // multi-row custom-prompt placeholder.
                const promptLines = Math.max(1, Math.ceil((msg.textRaw || '').length / (viewport.columns || 80)));
                return promptLines * Math.round(viewport.logFontSizePx * 1.4) + 6;
            }

            const lineHeightMult = retroMode ? 1.4 : 1.5;
            if (msg.isEmpty) return Math.round(viewport.logFontSizePx * lineHeightMult);

            const charCount = (msg.textOnly || msg.textRaw || msg.commText || '').length;
            const cols = Math.max(1, viewport.columns || 80);
            let lineCount = Math.max(1, Math.ceil(charCount / cols));
            if (msg.isRoomName && hasMergedRoomDescription(msg.html)) {
                if (collapseRoomDescriptionsRef.current) {
                    lineCount += 1;
                } else {
                    const descLines = (msg.html.match(/<div class="room-desc-line">/g) || []).length;
                    lineCount += Math.max(1, descLines);
                }
            }
            let h = lineCount * Math.round(viewport.logFontSizePx * lineHeightMult) + (isComm ? 48 : 0);
            if (msg.type === 'user' && !msg.serverCompact) h += retroMode ? 14 : 24;
            if (!msg.serverCompact && (
                msg.isCombatBlockStart ||
                msg.isCommBlockStart ||
                msg.isSocialBlockStart ||
                msg.isWeatherBlockStart ||
                msg.isMovementBlockStart ||
                msg.isStatusBlockStart ||
                (msg.isRoomBlockStart && !messagesRef.current[index - 1]?.isEmpty)
            )) {
                const blockPad = Math.round(viewport.logFontSizePx * 1.2);
                h += msg.isRoomBlockStart && messagesRef.current[index - 1]?.type === 'user'
                    ? Math.max(0, blockPad - 8)
                    : blockPad;
            }
            if (showBlockHeaders && msg.isCommBlockStart) h += 24;
            return h;
        }, [viewport.columns, viewport.logFontSize, viewport.logFontSizePx, showBlockHeaders, retroMode]),
        overscan: 6,
        rangeExtractor,
    });
    // The virtualizer exposes this on the instance, rather than in its options.
    // Live follow owns the bottom edge. Scrollback only anchors rows above it.
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) =>
        !isLockedToBottomRef.current && item.start < (instance.scrollOffset ?? 0);

    const wasShaperOpenRef = useRef(isShaperOpen);
    useEffect(() => {
        const wasOpen = wasShaperOpenRef.current;
        const isOpen = isShaperOpen;
        wasShaperOpenRef.current = isOpen;
        if (!wasOpen || isOpen) return;

        const resyncLogLayout = () => {
            virtualizer.measure();
            if (viewport.isLockedToBottomRef.current) {
                viewport.scrollToBottom(true, true, 'ShaperClosed');
            }
        };

        requestAnimationFrame(() => {
            resyncLogLayout();
            requestAnimationFrame(resyncLogLayout);
        });
    }, [isShaperOpen, virtualizer, viewport]);

    // One follow request per output change; virtual size and viewport changes
    // have their own observers. Avoid geometry reads on unrelated client renders.
    React.useLayoutEffect(() => {
        if (isLockedToBottomRef.current) scrollToBottom(true, true, 'NewMessage');
    }, [displayMessages, isLockedToBottomRef, scrollToBottom]);

    React.useLayoutEffect(() => {
        if (isReadingHistory && liveLogRef.current) {
            liveLogRef.current.scrollTop = liveLogRef.current.scrollHeight;
        }
    }, [isReadingHistory, liveDisplayMessages, paneHeightPercent]);

    // The live eighth is a readout. Wheel input anywhere in the split log
    // should move history, while live output stays pinned to its newest line.
    React.useEffect(() => {
        const liveLog = liveLogRef.current;
        const historyLog = scrollContainerRef.current;
        if (!isReadingHistory || !liveLog || !historyLog) return;

        const scrollHistory = (event: WheelEvent) => {
            if (event.ctrlKey) return;
            event.preventDefault();
            historyLog.scrollTop += event.deltaY;
            onWheelRef.current?.(event as any);
        };
        liveLog.addEventListener('wheel', scrollHistory, { passive: false });
        return () => liveLog.removeEventListener('wheel', scrollHistory);
    }, [isReadingHistory, scrollContainerRef]);

    React.useLayoutEffect(() => {
        virtualizer.measure();
        const container = scrollContainerRef.current;
        if (!container) return;
        const nodes = container.querySelectorAll<HTMLElement>('[data-index]:not(.latest-log-prompt)');
        // Read all row heights before resizing any cached item.
        const sizes = Array.from(nodes, node => ({
            index: virtualizer.indexFromElement(node),
            size: node.getBoundingClientRect().height,
        }));
        sizes.forEach(({ index, size }) => virtualizer.resizeItem(index, size));
    }, [collapseRoomDescriptions, collapseCombatDetails, showObsidianHints, virtualizer, scrollContainerRef]);

    const totalSize = virtualizer.getTotalSize();
    useLogJitterMonitor({
        scrollContainerRef,
        latestPromptRef,
        isLockedToBottomRef,
        isAutoScrollingRef: viewport.isAutoScrollingRef,
        isReadingHistory,
        totalSize,
    });
    React.useLayoutEffect(() => {
        if (viewport.isLockedToBottomRef.current && !isUserScrollingRef.current) {
            viewport.scrollToBottom(true, true, 'VirtualizerResize');
        }
    }, [totalSize, isLockedToBottomRef, scrollToBottom]);

    const virtualItems = virtualizer.getVirtualItems();
    // At the live edge, anchor the rendered tail by its actual bottom rather
    // than by estimated heights above it. History retains normal offsets.
    const anchorLiveTail = !isReadingHistory && isLockedToBottomRef.current
        && (virtualItems[0]?.index ?? 0) > 0
        && virtualItems[virtualItems.length - 1]?.index === virtualizer.options.count - 1;
    const [isMobileMapExpanded, setIsMobileMapExpanded] = React.useState(false);
    useEffect(() => {
        if (!viewport.isMobile && isMobileMapExpanded) setIsMobileMapExpanded(false);
    }, [viewport.isMobile, isMobileMapExpanded]);
    const pinnedRoom = useStickyRoomName(stickyRoomEnabled, stickyRoomCandidate, scrollContainerRef, layoutRef,
        virtualItems[0]?.index, virtualItems[virtualItems.length - 1]?.index, totalSize);
    const pinnedRoomName = pinnedRoom?.message;
    const pinnedRoomTitle = (pinnedRoomName?.textOnly || pinnedRoomName?.textRaw || '').trim().toLowerCase();
    const matchingCurrentRoom = Boolean(currentRoomName.trim() && pinnedRoomTitle.startsWith(currentRoomName.trim().toLowerCase()));
    const pinnedDescription = pinnedRoomName && pinnedRoom?.showDescription
        ? roomDescriptionPreviews.get(pinnedRoomName.id) || extractRoomDescriptionPreview(pinnedRoomName.html)
            || (matchingCurrentRoom ? currentRoomDescription : '')
        : '';

    return (
        <div ref={layoutRef} className={`message-log-layout${isReadingHistory ? ' reading-history' : ''}`} style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', overflow: 'hidden', position: 'relative' }}>
            <PinnedGearReport onLogClick={onLogClick} />
            <div id="mobile-people-log-view-slot" />
            {viewport.isMobile && <div className={`mobile-log-map-widget${isMobileMapExpanded ? ' is-expanded' : ''}`}>
                <div className="mobile-log-map-info">
                <details className="client-time-control mobile-map-time-control">
                    <summary className="client-time-chip" aria-label="Time and environment details">
                        <MobileHeaderTime />
                        <HeaderEnvironmentStrip showTime={false} roomTerrainOnly />
                        <ChevronDown className="client-time-chevron" size={11} strokeWidth={1.5} aria-hidden="true" />
                    </summary>
                    <div className="client-time-expanded">
                        <MobileHeaderTime expanded showTime={false} />
                        <HeaderEnvironmentStrip showTime={false} />
                    </div>
                </details>
                {viewport.isLandscape && <MobileMapInfoControls execute={command => executeCommand(command)} haptic={triggerHaptic} />}
                </div>
                <div className="mobile-log-map-slot" data-map-visible="true" aria-label="Minimap">
                    <MobileMapExpandButton
                        expanded={isMobileMapExpanded}
                        onToggle={() => setIsMobileMapExpanded(prev => !prev)}
                        haptic={triggerHaptic}
                    />
                </div>
                {!viewport.isLandscape && <MobileMapInfoControls execute={command => executeCommand(command)} haptic={triggerHaptic} />}
            </div>}
            {pinnedRoomName && (
                <div className="retro-sticky-room-name" data-sticky-room-id={pinnedRoomName.id}
                    onClick={onLogClick} onPointerDown={handlePointerDownInternal} onPointerUp={handlePointerUpInternal}>
                    <div className="message is-room-name"><div className="message-content">
                        <RoomTitleBadge msg={pinnedRoomName} roomColor={colors.roomColor} />
                        {pinnedDescription && <StickyRoomDescription description={pinnedDescription}
                            compact={collapseRoomDescriptions} />}
                    </div></div>
                </div>
            )}
            <div
                className={`message-log${inCombat ? ' combat-mode' : ''}${isSpectateMode ? ' spectate-mode' : ''}${keepLogTextOnOneLine ? ' keep-text-on-one-line' : ''}`}
                ref={scrollContainerRef}
                onScroll={handleScroll}
                onMouseDownCapture={e => {
                    const inputEl = document.querySelector('.input-field');
                    if (viewport.isMobile && inputEl && document.activeElement === inputEl && (e.target as HTMLElement).closest?.('.inline-btn')) {
                        // Keep the command input focused while tapping a log entity.
                        // Preventing the compatibility mouse-down default avoids the
                        // browser dismissing the mobile keyboard before the click.
                        e.preventDefault();
                    }
                }}
                onPointerDown={handlePointerDownInternal}
                onPointerUp={handlePointerUpInternal}
                onPointerCancel={handlePointerUpInternal}
                onClick={onLogClick}
                onMouseUp={handlePointerUpInternal as any}
                onDragStart={onDragStart}
                onDragEnd={onDragEnd}
            >

                <div
                    style={{
                        height: `${totalSize}px`,
                        width: '100%',
                        position: 'relative',
                        pointerEvents: 'auto',
                    }}
                >
                    <div
                        className="message-log-virtual-window"
                        style={{
                            position: 'absolute',
                            top: anchorLiveTail ? undefined : 0,
                            bottom: anchorLiveTail ? 0 : undefined,
                            left: 0,
                            width: '100%',
                            transform: anchorLiveTail ? undefined : `translate3d(0, ${virtualItems[0]?.start ?? 0}px, 0)`,
                            pointerEvents: 'auto',
                        }}
                    >
                    {(() => {
                        const nowMs = Date.now();
                        const minRecentVIndex = isTextRevealEnabled ? virtualItems.reduce((min, vi) => {
                            const m = displayMessages[vi.index];
                            return m && (nowMs - m.timestamp < 600) ? Math.min(min, vi.index) : min;
                        }, Infinity) : Infinity;
                        return virtualItems.map((virtualItem, itemIdx) => {
                        const prevItem = itemIdx > 0 ? virtualItems[itemIdx - 1] : undefined;
                        const gapPx = prevItem && prevItem.index + 1 !== virtualItem.index
                            ? Math.max(0, virtualItem.start - prevItem.end)
                            : 0;
                        const msg = displayMessages[virtualItem.index];
                        const batchOffset = isTextRevealEnabled && msg && (nowMs - msg.timestamp < 600) ? virtualItem.index - minRecentVIndex : 0;
                        const grayscale = msg && recentLogColors ? getLogGrayscale(msg, recentLogColors) : undefined;
                        return (
                            <React.Fragment key={virtualItem.key}>
                                {gapPx > 0 && <div style={{ height: `${gapPx}px`, pointerEvents: 'none' }} aria-hidden="true" />}
                                <div
                                    data-index={virtualItem.index}
                                    data-log-grayscale={grayscale}
                                    ref={virtualizer.measureElement}
                                    style={{
                                        width: '100%',
                                        contain: 'layout style',
                                        pointerEvents: 'auto',
                                    }}
                                >
                                    <MessageItem
                                        msg={msg as any}
                                        inspectionRow={inspection?.rows.get(msg.id)}
                                        inspectionColumns={inspection?.widths.get(msg.id)}
                                        isGearInspection={inspection?.gearRows.has(msg.id)}
                                        showRetroScore={inspection && !inspection.characterRows.has(msg.id)}
                                        alignCombatVitals={alignCombatVitals}
                                        useOriginalPrompt={msg.type === 'prompt' && !useEnhancedPrompt}
                                        showCurrentRoomNote={virtualItem.index === roomNoteEndIndex}
                                        inCombat={inCombat}
                                        scrollToBottom={scrollToBottom}
                                        executeCommand={executeCommand}
                                        setParley={setParley}
                                        triggerHaptic={triggerHaptic}
                                        playClickSound={playClickSound}
                                        isTimestampEnabled={isTimestampEnabled}
                                        isNewbieMode={isNewbieMode}
                                        viewport={viewport}
                                        isTextRevealEnabled={isTextRevealEnabled}
                                        isAwaitingResponse={msg.type === 'user' && msg.id === awaitingResponseUserId}
                                        showPendingSpinner={msg.type === 'user' && showPendingCommandIndicator && msg.id === awaitingResponseUserId}
                                        batchOffset={batchOffset}
                                        colors={colors}

                                        isDescriptionCollapsed={collapseRoomDescriptions && (msg.isRoomName || msg.isRoomContentsLine)}
                                        roomHasContents={roomsWithContents.has(msg.id)}
                                        followsRoomName={Boolean(msg.isRoomContentsStart && (displayMessages[virtualItem.index - 1]?.isRoomName || displayMessages[virtualItem.index - 1]?.type === 'room-description'))}
                                        followsUserCommand={Boolean(msg.isRoomBlockStart && displayMessages[virtualItem.index - 1]?.type === 'user')}
                                        followsEmptyLine={Boolean(msg.isRoomBlockStart && displayMessages[virtualItem.index - 1]?.isEmpty)}
                                        roomDescriptionPreview={msg.isRoomName ? roomDescriptionPreviews.get(msg.id) : undefined}
                                        onToggleRoomDescription={handleToggleRoomDescription}
                                        isCombatDetailsCollapsed={collapseCombatDetails}
                                        onToggleCombatDetails={handleToggleCombatDetails}
                                        hintLines={hintsById?.get(msg.id)}
                                    />
                                </div>
                            </React.Fragment>
                        );
                    });
                    })()}
                    </div>
                </div>
                {showPendingCommandIndicator && (
                    <div className="command-pending-indicator" role="status" aria-live="polite" aria-label="Waiting for server response">
                        <span className="command-pending-cursor" aria-hidden="true" />
                    </div>
                )}
                <div className="log-bottom-spacer" ref={messagesEndRef} style={{ height: '4px', flexShrink: 0 }} />
            </div>
            {isReadingHistory && (
                <>
                    <div
                        className={`message-log-live-resizer${isResizingLivePane ? ' is-resizing' : ''}`}
                        role="separator"
                        aria-label="Resize latest log output panel"
                        aria-orientation="horizontal"
                        aria-valuemin={10}
                        aria-valuemax={65}
                        aria-valuenow={Math.round(paneHeightPercent)}
                        aria-valuetext={`${Math.round(paneHeightPercent)}% of log height`}
                        tabIndex={0}
                        onPointerDown={onLivePaneResizePointerDown}
                        onPointerMove={onLivePaneResizePointerMove}
                        onPointerUp={onLivePaneResizePointerUp}
                        onPointerCancel={onLivePaneResizePointerCancel}
                        onKeyDown={onLivePaneResizeKeyDown}
                    />
                    <div className="message-log-live-pane" style={{ flex: `0 0 ${paneHeightPercent}%` }}>
                        <div className="message-log-live-heading">
                            <button type="button" onClick={returnToLive} aria-label="Return to latest log output">Back to live ↓</button>
                        </div>
                        <div
                            className={`message-log message-log-live-content${keepLogTextOnOneLine ? ' keep-text-on-one-line' : ''}`}
                            ref={liveLogRef}
                            aria-label="Latest game events"
                        >
                            {liveDisplayMessages.slice(-30).map((msg, index) => keepRetroPromptDocked && msg === latestPrompt ? null : (
                                <MessageItem
                                    key={msg === latestPrompt ? latestPromptKey : msg.id}
                                    msg={msg}
                                    inspectionRow={inspection?.rows.get(msg.id)}
                                    inspectionColumns={inspection?.widths.get(msg.id)}
                                    isGearInspection={inspection?.gearRows.has(msg.id)}
                                    showRetroScore={inspection && !inspection.characterRows.has(msg.id)}
                                    alignCombatVitals={alignCombatVitals}
                                    useOriginalPrompt={msg.type === 'prompt' && !useEnhancedPrompt}
                                    useCompactPrompt={useEnhancedPrompt && msg === latestPrompt && isObsidianMode && theme !== 'light'}
                                    frameSpectatePrompt={msg === latestPrompt && dockSpectatePrompt}
                                    showCurrentRoomNote={liveDisplayMessages.length - Math.min(30, liveDisplayMessages.length) + index === roomNoteEndIndex}
                                    inCombat={inCombat}
                                    scrollToBottom={returnToLive}
                                    executeCommand={executeCommand}
                                    setParley={setParley}
                                    triggerHaptic={triggerHaptic}
                                    playClickSound={playClickSound}
                                    isTimestampEnabled={isTimestampEnabled}
                                    isNewbieMode={isNewbieMode}
                                    viewport={viewport}
                                    isTextRevealEnabled={isTextRevealEnabled}
                                    isAwaitingResponse={msg.type === 'user' && msg.id === awaitingResponseUserId}
                                    showPendingSpinner={msg.type === 'user' && showPendingCommandIndicator && msg.id === awaitingResponseUserId}
                                    batchOffset={0}
                                    colors={colors}

                                    isDescriptionCollapsed={collapseRoomDescriptions && (msg.isRoomName || msg.isRoomContentsLine)}
                                    roomHasContents={roomsWithContents.has(msg.id)}
                                    followsRoomName={Boolean(msg.isRoomContentsStart && (liveDisplayMessages[liveDisplayMessages.length - Math.min(30, liveDisplayMessages.length) + index - 1]?.isRoomName || liveDisplayMessages[liveDisplayMessages.length - Math.min(30, liveDisplayMessages.length) + index - 1]?.type === 'room-description'))}
                                    followsUserCommand={Boolean(msg.isRoomBlockStart && liveDisplayMessages[liveDisplayMessages.length - Math.min(30, liveDisplayMessages.length) + index - 1]?.type === 'user')}
                                    followsEmptyLine={Boolean(msg.isRoomBlockStart && liveDisplayMessages[liveDisplayMessages.length - Math.min(30, liveDisplayMessages.length) + index - 1]?.isEmpty)}
                                    roomDescriptionPreview={msg.isRoomName ? roomDescriptionPreviews.get(msg.id) : undefined}
                                    onToggleRoomDescription={handleToggleRoomDescription}
                                    isCombatDetailsCollapsed={collapseCombatDetails}
                                    onToggleCombatDetails={handleToggleCombatDetails}
                                    hintLines={hintsById?.get(msg.id)}
                                />
        
                            ))}
                            {showPendingCommandIndicator && (
                                <div className="command-pending-indicator" role="status" aria-live="polite" aria-label="Waiting for server response">
                                    <span className="command-pending-cursor" aria-hidden="true" />
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
            {dockedPrompt && (
                <div
                    key={latestPromptKey}
                    ref={latestPromptRef}
                    className="latest-log-prompt"
                    data-index={displayMessages.length - 1}
                    onClick={onLogClick}
                >
                    <MessageItem
                        msg={dockedPrompt}
                        alignCombatVitals={alignCombatVitals}
                        useOriginalPrompt={!useEnhancedPrompt}
                        useCompactPrompt={useEnhancedPrompt && isObsidianMode && theme !== 'light'}
                        frameSpectatePrompt={dockSpectatePrompt}
                        inCombat={inCombat}
                        scrollToBottom={scrollToBottom}
                        executeCommand={executeCommand}
                        setParley={setParley}
                        triggerHaptic={triggerHaptic}
                        playClickSound={playClickSound}
                        isTimestampEnabled={isTimestampEnabled}
                        isNewbieMode={isNewbieMode}
                        viewport={viewport}
                        isTextRevealEnabled={isTextRevealEnabled}
                        batchOffset={0}
                        colors={colors}

                    />
                </div>
            )}
            {/* Keep the portal host mounted independently of prompt and history updates. */}
            <div id="retro-character-footer" />
        </div>
    );
};

export default withUiProfiler('Log', React.memo(MessageLog));


