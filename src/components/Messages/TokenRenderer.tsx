import { toThemeLinkedColor } from '../../utils/themeLinkedColors';
import { formatRoomFightingTokens } from '../../utils/roomFightingTokens';
import { formatEmphasizedLogTokens } from '../../utils/sensesRecoveryTokens';
/** @file TokenRenderer.tsx — Renders parsed game text and inline entity highlights. */

import React, { useMemo } from 'react';
import { Token, EntityToken, AnsiToken, TextToken, UrlToken } from '../../types';
import { buildMumeLinkTitle, extractMumeHelpTopicFromUrl, sanitizeMumeLinkHref } from '../../utils/mumeLinkXml';
import { useTokenHighlight } from '../../context/GameContext';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUIStore } from '../../stores/useUIStore';
import { useShallow } from 'zustand/react/shallow';
import { getInlineGlowColor } from '../../utils/inlineActionModel';
import { getEntityHighlightKind, getInlineCategoryAxes } from '../../utils/inlineCategoryAxes';
import { extractMumeKeyword } from '../../utils/gameUtils';
import { classifyItemTier } from '../../utils/itemTier';
import { isObjectSelected } from '../../utils/selectionUtils';
import { Box, DoorOpen, UserRound } from 'lucide-react';
import { NpcEntityIcon } from './EntityTypeIcons';
import { getPromptVitalValueRanges, PromptTextRange, PromptVitalPercentages } from '../../utils/promptVitalText';
import { getScoreVitalRanges } from '../../utils/scoreVitalRanges';
import { isVitalLow } from '../../utils/vitalStatus';
import { useLogTargetMatch } from '../../hooks/useLogTargetMatch';
import { ItemConditionText } from './ItemConditionText';
import { ShopLogText } from './ShopLogText';
import { parseShopLogLine } from '../../hooks/shopLogLine';
import { formatNumberedTargetLabel } from '../../utils/numberedTargetLabel';

import { MessageType } from '../../types';

interface TargetHighlightProps {
    className: string;
    'data-target-kind'?: ReturnType<typeof getEntityHighlightKind>;
}

const TARGET_WORD_PATTERN = '[^a-zA-Z0-9\\u00C0-\\u00FF]';
const TARGET_HIGHLIGHT_CLASSES = new Set(['active-target', 'is-target', 'target-highlighter']);
const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildTargetMatcher = (target: string | null) => {
    const normalized = target?.trim().toLowerCase() || null;
    if (!normalized || normalized.length < 2) return null;
    return {
        value: normalized,
        regex: new RegExp(`(?:^|${TARGET_WORD_PATTERN})(${escapeRegex(normalized)})(?=${TARGET_WORD_PATTERN}|$)`, 'gi')
    };
};

export const getEntityTypeIcon = (categoryId?: string) => {
    if (!categoryId || categoryId === 'cat-room') return null;
    if (categoryId === 'cat-exit') return { kind: 'exit', label: 'Exit', icon: DoorOpen };
    if (['cat-npc', 'cat-enemy', 'cat-neutral'].includes(categoryId)) return { kind: 'npc', label: 'Entity', icon: NpcEntityIcon };
    if (['cat-ally', 'cat-ally-remote', 'cat-player', 'player'].includes(categoryId)) return { kind: 'ally', label: 'Ally', icon: UserRound };
    if (categoryId.includes('object') || categoryId.includes('item') || categoryId === 'cat-container-item') {
        return { kind: 'object', label: 'Object', icon: Box };
    }
    return null;
};

export interface TokenRendererProps {
    tokens?: Token[];
    fallbackHtml?: string;
    type?: MessageType;
    forceBoldEntities?: boolean;
    splitFirstWord?: boolean;
    wordReveal?: boolean;
    disableWordWrap?: boolean;
    disableRoomInline?: boolean;
    isRoomContentsLine?: boolean;
    preferSettingsEntityColor?: boolean;
    highlightPromptVitals?: boolean;
    highlightScoreVitals?: boolean;
    promptVitalPercentages?: PromptVitalPercentages;
    exitTerrainColors?: Readonly<Record<string, string>>;
    exitMarkerColors?: Readonly<Record<string, string>>;
    highlightLogEmphasis?: boolean;
    metadata?: {
        id?: string;
        context?: string;
        category?: string;
        cmd?: string;
        action?: string;
        parent?: string;
    };
}

export const TokenRenderer: React.FC<TokenRendererProps> = ({
    tokens: originalTokens,
    fallbackHtml,
    type,
    forceBoldEntities = false,
    splitFirstWord = false,
    wordReveal = false,
    disableWordWrap = false,
    disableRoomInline = false,
    isRoomContentsLine = false,
    preferSettingsEntityColor = false,
    highlightPromptVitals = false,
    highlightScoreVitals = false,
    promptVitalPercentages,
    exitTerrainColors,
    exitMarkerColors,
    highlightLogEmphasis = false,
    metadata: propMetadata
}) => {
    const {
        target,
        opponentId,
        opponentName,
        groupMemberNames,
        inlineCategories,
        selectedObjectIds,
        inCombat,
    } = useTokenHighlight();
    const settings = useSettingsStore(useShallow(s => ({
        playerColor: s.playerColor,
        enemyColor: s.enemyColor,
        neutralColor: s.neutralColor,
        npcColor: s.npcColor,
        objectColor: s.objectColor,
        roomColor: s.roomColor,
        theme: s.theme,
        isTextRevealEnabled: s.isTextRevealEnabled,
        isClassicMode: s.isClassicMode,
        isPerformanceMode: s.isPerformanceMode,
        isImmersionMode: s.isImmersionMode,
        isImmersionTextAnimationsEnabled: s.isImmersionTextAnimationsEnabled,
    })));
    const tokens = useMemo(() => {
        if (!originalTokens) return originalTokens;
        const roomTokens = isRoomContentsLine ? formatRoomFightingTokens(originalTokens) : originalTokens;
        const enemyColor = getInlineGlowColor('cat-enemy', inlineCategories, { enemy: settings.enemyColor }, settings.theme) || settings.enemyColor;
        return highlightLogEmphasis ? formatEmphasizedLogTokens(roomTokens, enemyColor) : roomTokens;
    }, [isRoomContentsLine, originalTokens, highlightLogEmphasis, inlineCategories, settings.enemyColor, settings.theme]);
    const popoverEntityId = useUIStore(state => state.popoverState?.entityId ?? null);
    const selectedTargetCategory = useUIStore(state => state.selectedTarget?.category ?? null);
    const selectedTargetKind = selectedTargetCategory ? getEntityHighlightKind(selectedTargetCategory) : undefined;
    const popoverSelection = useMemo(() => popoverEntityId
        ? new Set([popoverEntityId])
        : null, [popoverEntityId]);

    const resolvedRoomColor = useMemo(() => {
        return toThemeLinkedColor(settings.roomColor, settings.theme) || '#22c55e';
    }, [settings.roomColor, settings.theme]);

    const promptVitalRangesByToken = useMemo(() => {
        const byToken = new Map<number, PromptTextRange[]>();
        if ((!highlightPromptVitals && !highlightScoreVitals) || !tokens?.length) return byToken;

        const text = tokens.map(token => token.content).join('');
        const ranges = highlightScoreVitals ? getScoreVitalRanges(text) : getPromptVitalValueRanges(text);
        let tokenStart = 0;
        tokens.forEach((token, tokenIndex) => {
            const tokenEnd = tokenStart + token.content.length;
            const tokenRanges = ranges.flatMap(range => {
                const start = Math.max(range.start, tokenStart);
                const end = Math.min(range.end, tokenEnd);
                const percent = range.vitalType ? promptVitalPercentages?.[range.vitalType] ?? range.percent : range.percent;
                return start < end ? [{ start: start - tokenStart, end: end - tokenStart, percent, vitalType: range.vitalType }] : [];
            });
            if (tokenRanges.length > 0) byToken.set(tokenIndex, tokenRanges);
            tokenStart = tokenEnd;
        });
        return byToken;
    }, [highlightPromptVitals, highlightScoreVitals, promptVitalPercentages, tokens]);

    const targetMatcher = useMemo(() => buildTargetMatcher(target), [target]);
    const currentTarget = targetMatcher?.value || null;
    const matchesTarget = useLogTargetMatch(currentTarget);
    const shouldWrapWords = !disableWordWrap && (
        wordReveal ||
        (!settings.isPerformanceMode && settings.isImmersionMode && settings.isImmersionTextAnimationsEnabled)
    );

    if (!tokens || tokens.length === 0) {
        if (!fallbackHtml) return null;
        if (settings.isClassicMode) {
            return <span dangerouslySetInnerHTML={{ __html: fallbackHtml }} />;
        }
        if (splitFirstWord && settings.isTextRevealEnabled) {
            if (fallbackHtml.includes('<')) {
                return <span className="first-word-static" dangerouslySetInnerHTML={{ __html: fallbackHtml }} />;
            } else {
                const match = fallbackHtml.match(/\s/);
                if (match && match.index !== undefined) {
                    const firstPart = fallbackHtml.substring(0, match.index);
                    const secondPart = fallbackHtml.substring(match.index);
                    return (
                        <>
                            <span className="first-word-static"><span>{firstPart}</span></span>
                            {secondPart && settings.isTextRevealEnabled && (
                                <span className="remaining-reveal-animated"><span>{secondPart}</span></span>
                            )}
                            {secondPart && !settings.isTextRevealEnabled && <span>{secondPart}</span>}
                        </>
                    );
                } else {
                    return <span className="first-word-static"><span>{fallbackHtml}</span></span>;
                }
            }
        }
        if (disableRoomInline) {
            return (
                <span
                    className="room-title-text"
                    dangerouslySetInnerHTML={{ __html: fallbackHtml }}
                />
            );
        }
        return <span dangerouslySetInnerHTML={{ __html: fallbackHtml }} />;
    }

    if (settings.isClassicMode) {
        return (
            <>
                {tokens.map((token, idx) => {
                    if (token.type === 'url') {
                        const u = token as UrlToken;
                        const safeHref = sanitizeMumeLinkHref(u.href);
                        if (!safeHref) return <React.Fragment key={idx}>{u.content}</React.Fragment>;
                        const helpTopic = extractMumeHelpTopicFromUrl(safeHref);
                        return (
                            <a
                                key={idx}
                                className="mume-link"
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-help-topic={helpTopic || undefined}
                                title={buildMumeLinkTitle(safeHref, helpTopic)}
                                style={u.style}
                            >
                                {u.content}
                            </a>
                        );
                    }
                    return <React.Fragment key={idx}>{token.content}</React.Fragment>;
                })}
            </>
        );
    }

    const shopLine = (!type || type === 'game')
        ? parseShopLogLine(tokens.map(token => token.content).join('')) : null;

    const propCategoryAxes = propMetadata?.category ? getInlineCategoryAxes(propMetadata.category) : null;
    
    const getTargetHighlightProps = (): TargetHighlightProps => ({
        className: 'is-target target-highlighter',
        'data-target-kind': selectedTargetKind,
    });

    const renderTextWithTarget = (
        text: string,
        key: string | number,
        extraClasses?: string,
        extraStyle?: React.CSSProperties
    ) => {
        const segmentClassName = shouldWrapWords
            ? `log-text-word${extraClasses ? ` ${extraClasses}` : ''}`
            : (extraClasses || undefined);
        if (!targetMatcher || !text.toLowerCase().includes(targetMatcher.value)) {
            return (
                <span key={key} className={segmentClassName} style={extraStyle}>
                    <ItemConditionText content={text} />
                </span>
            );
        }

        const parts = [];
        let lastIndex = 0;
        let match;
        const regex = targetMatcher.regex;
        regex.lastIndex = 0;

        while ((match = regex.exec(text)) !== null) {
            let matchContent = match[0];
            let matchIndex = match.index;
            let targetMatch = match[1];

            // If match includes a boundary character at the start, skip it
            if (matchContent.length > targetMatch.length) {
                matchIndex += 1;
            }

            // Add the text before the match
            if (matchIndex > lastIndex) {
                parts.push(
                    <span key={`condition-${lastIndex}`} className={segmentClassName} style={extraStyle}>
                        <ItemConditionText content={text.substring(lastIndex, matchIndex)} source={text} offset={lastIndex} />
                    </span>
                );
            }

            parts.push(
                <span
                    key={`target-${matchIndex}`}
                    {...getTargetHighlightProps()}
                    style={extraStyle}
                >
                    <ItemConditionText content={targetMatch} source={text} offset={matchIndex} />
                </span>
            );
            lastIndex = matchIndex + targetMatch.length;
            // Avoid infinite loops if match is empty
            if (regex.lastIndex === match.index) regex.lastIndex++;
        }

        if (lastIndex < text.length) {
            parts.push(
                <span key={`condition-${lastIndex}`} className={segmentClassName} style={extraStyle}>
                    <ItemConditionText content={text.substring(lastIndex)} source={text} offset={lastIndex} />
                </span>
            );
        }

        return <React.Fragment key={key}>{parts}</React.Fragment>;
    };

    if (shopLine) {
        const stockNumber = shopLine.number.match(/\d+/)?.[0];
        const shopId = `shopitem:${stockNumber}`;
        const selected = stockNumber && (isObjectSelected(selectedObjectIds || new Set(), shopId, 'cat-shop-stock')
            || Boolean(popoverSelection && isObjectSelected(popoverSelection, shopId, 'cat-shop-stock')));
        return <ShopLogText line={shopLine} itemContent={stockNumber ? <span className={`inline-btn${selected ? ' selected' : ''}`} data-id={shopId} data-cmd="inline-shopitem" data-category="cat-shop-stock" data-context={stockNumber} data-action="menu" data-menu-display="list">{renderTextWithTarget(shopLine.item, 'shop-item')}</span> : undefined} />;
    }

    const renderPromptVitalText = (text: string, tokenIndex: number, textOffset = 0): React.ReactNode => {
        const ranges = promptVitalRangesByToken.get(tokenIndex) || [];
        const matchingRanges = ranges.filter(range => range.end > textOffset && range.start < textOffset + text.length);
        if (matchingRanges.length === 0) return text;

        const parts: React.ReactNode[] = [];
        let cursor = 0;
        const pushContext = (content: string, key: string) => {
            if (content) parts.push(<span key={key} className="prompt-non-vital-text">{content}</span>);
        };
        matchingRanges.forEach((range, rangeIndex) => {
            const start = Math.max(range.start, textOffset) - textOffset;
            const end = Math.min(range.end, textOffset + text.length) - textOffset;
            if (start > cursor) pushContext(text.slice(cursor, start), `prompt-context-${tokenIndex}-${rangeIndex}`);
            parts.push(
                <span
                    key={`prompt-vital-${tokenIndex}-${rangeIndex}`}
                    className={`prompt-vital-value${isVitalLow(range.percent) ? ' is-low-vital' : ''}`}
                    data-vital-percent={range.percent === undefined ? undefined : ''}
                    data-vital-type={range.vitalType}
                    style={range.percent === undefined ? undefined : { '--prompt-vital-percent': `${range.percent}%` } as React.CSSProperties}
                >
                    {text.slice(start, end)}
                </span>
            );
            cursor = end;
        });
        if (cursor < text.length) pushContext(text.slice(cursor), `prompt-context-tail-${tokenIndex}`);
        return <>{parts}</>;
    };

    const renderTokenText = (
        text: string,
        tokenIndex: number | string,
        textOffset = 0,
        source = text
    ): React.ReactNode => highlightPromptVitals || highlightScoreVitals
        ? renderPromptVitalText(text, Number(tokenIndex), textOffset)
        : <ItemConditionText content={text} source={source} offset={textOffset} />;

    const renderToken = (token: Token, idx: number | string, textOverride?: string) => {
        const content = textOverride !== undefined ? textOverride : token.content;
        let isTargetMatch = matchesTarget(content, token.type === 'entity'
            ? { ...token.metadata, ...propMetadata } : undefined);

        if (token.type === 'entity') {
            const e = token as EntityToken;
            const isAuto = e.metadata?.extraClasses?.includes('auto-occupant');
            const defaultContext = e.metadata?.context || extractMumeKeyword(content);
            const tokenCategoryId = propMetadata?.category || e.metadata?.category;
            const categoryAxes = getInlineCategoryAxes(tokenCategoryId);
            const entityId = propMetadata?.id || e.entityId;
            const isSelectedEntity = !!entityId && isObjectSelected(selectedObjectIds || new Set(), entityId, tokenCategoryId);
            const extraClasses = [...(e.metadata?.extraClasses || [])].filter(className =>
                !isSelectedEntity || !TARGET_HIGHLIGHT_CLASSES.has(className)
            );
            if (!categoryAxes.isTargetable) isTargetMatch = false;
            const isItemEntity = categoryAxes.isObject || tokenCategoryId === 'cat-container-item';
            const itemTier = isItemEntity ? classifyItemTier(content) : undefined;
            
            if (isSelectedEntity) {
                extraClasses.push('selected');
            } else if (isTargetMatch) {
                extraClasses.push('is-target');
                extraClasses.push('target-highlighter');
            }
            if (itemTier?.tier) {
                extraClasses.push(`inline-item-tier-${itemTier.tier}`);
            }

            const isNpc = categoryAxes.categoryId === 'cat-npc' ||
                tokenCategoryId === 'cat-npc' ||
                tokenCategoryId === 'npc' ||
                e.metadata?.kind === 'npc' ||
                Boolean(e.metadata?.isNpc);
            if (isNpc) {
                extraClasses.push('inline-btn-npc');
                extraClasses.push('npc-highlighter');
            }

            const isRoom = categoryAxes.family === 'room' || e.metadata?.kind === 'room';
            if (isRoom && disableRoomInline) {
                const roomTextStyle: React.CSSProperties = { ...(e.metadata?.style || {}) };
                return (
                    <span
                        key={idx}
                        className="room-title-text"
                        style={Object.keys(roomTextStyle).length > 0 ? roomTextStyle : undefined}
                    >
                        {content}
                    </span>
                );
            }
            const props: any = {
                className: `${isRoom ? 'inline-btn room-name-inline' : `inline-btn`} ${extraClasses.join(' ')}`.trim(),
            };

            props['data-id'] = propMetadata?.id || e.entityId;
            if (e.metadata?.displayOrdinal) props['data-display-name'] = content;
            props['data-cmd'] = propMetadata?.cmd || e.metadata?.cmd || propMetadata?.category || e.metadata?.category || (isAuto ? (e.metadata?.kind || content) : content);
            props['data-context'] = propMetadata?.context || defaultContext;
            props['data-category'] = tokenCategoryId;
            props['data-inline-category'] = isRoom ? 'cat-room' : !tokenCategoryId && isNpc ? 'cat-npc' : !tokenCategoryId && e.metadata?.kind === 'object' ? 'cat-room-object' : categoryAxes.categoryId;
            props['data-target-kind'] = getEntityHighlightKind(tokenCategoryId);
            if (isNpc) {
                props['data-kind'] = 'npc';
            }
            props['data-targetable'] = categoryAxes.isTargetable ? 'true' : 'false';
            if (propMetadata?.action || e.metadata?.action || isRoom) props['data-action'] = propMetadata?.action || e.metadata?.action || 'menu';
            
            const parent = propMetadata?.parent || e.metadata?.parent;
            if (parent) {
                props['data-parent-noun'] = parent;
            }
            if (e.metadata?.hasDoor !== undefined) {
                props['data-has-door'] = e.metadata.hasDoor ? 'true' : 'false';
            }
            if (e.metadata?.isClosed !== undefined) {
                props['data-exit-closed'] = e.metadata.isClosed ? 'true' : 'false';
            }

            const selectedId = props['data-id'];
            if (selectedId) {
                if (popoverSelection) {
                    if (isObjectSelected(popoverSelection, selectedId, props['data-category'])) {
                        props.className = `${props.className} menu-active`.trim();
                    }
                }
            }

            const isLivingCategory = tokenCategoryId === 'cat-enemy'
                || tokenCategoryId === 'cat-npc'
                || tokenCategoryId === 'cat-ally'
                || tokenCategoryId === 'cat-ally-remote'
                || tokenCategoryId === 'cat-neutral'
                || tokenCategoryId === 'cat-mount';

            let isOpponentMatch = false;
            if (isLivingCategory && (inCombat || opponentId || opponentName)) {
                if (opponentId && entityId && String(opponentId) === String(entityId)) {
                    isOpponentMatch = true;
                } else if (opponentName) {
                    const normOpponent = opponentName.replace(/^[*-]+|[*-]+$/g, '').replace(/^(a|an|the)\s+/i, '').trim().toLowerCase();
                    const entityName = (content || e.metadata?.context || '').toLowerCase();
                    const normEntity = entityName.replace(/^[*-]+|[*-]+$/g, '').replace(/^(a|an|the)\s+/i, '').trim().toLowerCase();
                    if (normOpponent && normEntity && (normOpponent === normEntity || (normEntity.length >= 4 && normOpponent.length >= 4 && (normOpponent.includes(normEntity) || normEntity.includes(normOpponent))))) {
                        isOpponentMatch = true;
                    }
                }
            }

            if (isOpponentMatch) {
                props.className = `${props.className} is-opponent`.trim();
            } else if (isLivingCategory && groupMemberNames && groupMemberNames.size > 0) {
                const normalizeName = (raw: string) => raw.replace(/^[*-]+|[*-]+$/g, '').replace(/^(a|an|the)\s+/i, '').trim().toLowerCase();
                const candidate = normalizeName(content);
                const preceding = (tokens || []).slice(0, idx).map(token => token.content).join('');
                const precedingName = normalizeName(`${preceding}${content}`);
                const isGroupmateMatch = groupMemberNames.has(candidate) || Array.from(groupMemberNames).some(member =>
                    member.includes(' ') && (precedingName === member || precedingName.endsWith(` ${member}`)));
                if (isGroupmateMatch) {
                    props.className = `${props.className} is-groupmate`.trim();
                }
            }

            // The selected category or kind color takes priority over parser hints.
            let style: React.CSSProperties = { ...(e.metadata?.style || {}) };

            const categoryColor: string | null = getInlineGlowColor(tokenCategoryId ? categoryAxes.categoryId : isNpc ? 'cat-npc' : e.metadata?.kind === 'object' ? 'cat-room-object' : tokenCategoryId, inlineCategories, {
                    player:  settings.playerColor  || undefined,
                    ally:    settings.playerColor  || undefined,
                    all:     settings.playerColor  || undefined,
                    enemy:   settings.enemyColor   || undefined,
                    neutral: settings.neutralColor || undefined,
                    npc:     settings.npcColor     || undefined,
                    object:  settings.objectColor  || undefined,
                    room:    settings.roomColor    || undefined,
                }, settings.theme) || e.metadata?.glowColor || e.metadata?.color || null;
            
            const senderSettingsColor = preferSettingsEntityColor
                ? categoryAxes.categoryId === 'cat-enemy' ? settings.enemyColor
                    : categoryAxes.categoryId === 'cat-neutral' ? settings.neutralColor
                        : categoryAxes.categoryId === 'cat-npc' || (!tokenCategoryId && isNpc) ? categoryColor
                            : categoryAxes.isCharacter ? categoryColor : settings.playerColor
                : null;
            const terrainColor = categoryAxes.family === 'exit' ? exitTerrainColors?.[e.metadata?.context || ''] : undefined;
            const exitColorOverride = categoryAxes.family === 'exit' && (Boolean(terrainColor) || inlineCategories.some(config => config.id === 'cat-exit' && 'color' in config && config.color));
            const entityColor = isRoom ? resolvedRoomColor : senderSettingsColor || ((categoryAxes.family === 'exit') && !exitColorOverride && e.metadata?.style?.color
                ? e.metadata.style.color
                : terrainColor || categoryColor);
            if (entityColor) {
                style['--glow-color'] = entityColor;
                if (exitColorOverride) style['--exit-custom-color'] = entityColor;
            }

            const tokenWordIdx = typeof idx === 'number' ? idx : 0;
            style['--word-idx'] = tokenWordIdx;
            style['--word-idx-delay'] = `${(tokenWordIdx * 0.08).toFixed(2)}s`;

            if (forceBoldEntities || isRoom || categoryAxes.categoryId === 'cat-enemy') {
                style.fontWeight = 'bold';
            }

            const marker = categoryAxes.family === 'exit' && /^(?:-[a-z]+-|=[a-z]+=|~[a-z]+~|\([a-z]+\)|\[[a-z]+\])$/i.test(content) ? content[0] : '';
            const markerColor = marker && exitMarkerColors?.[marker];
            const button = (
                <span 
                    {...props} 
                    style={Object.keys(style).length > 0 ? style : undefined}
                >
                    {markerColor ? <><span className="exit-route-marker" style={{ '--exit-marker-color': markerColor } as React.CSSProperties}>{marker}</span><ItemConditionText content={content.slice(1, -1)} /><span className="exit-route-marker" style={{ '--exit-marker-color': markerColor } as React.CSSProperties}>{content.at(-1)}</span></> : <ItemConditionText content={e.metadata?.displayOrdinal ? formatNumberedTargetLabel(content, e.metadata.context) : content} />}
                </span>
            );

            return React.cloneElement(button, { key: idx });
        }

        switch (token.type) {
            case 'url': {
                const u = token as UrlToken;
                const safeHref = sanitizeMumeLinkHref(u.href);
                const urlClasses = [
                    'mume-link',
                    ...(u.classes || []),
                    ...(isTargetMatch && targetMatcher ? ['is-target', 'target-highlighter'] : [])
                ].filter(Boolean).join(' ');
                if (!safeHref) {
                    return <span key={idx} className={u.classes?.join(' ') || undefined} style={u.style}>{content}</span>;
                }
                const helpTopic = extractMumeHelpTopicFromUrl(safeHref);
                return (
                    <a
                        key={idx}
                        className={urlClasses}
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-help-topic={helpTopic || undefined}
                        title={buildMumeLinkTitle(safeHref, helpTopic)}
                        style={u.style}
                    >
                        {content}
                    </a>
                );
            }
            case 'ansi':
                const a = token as AnsiToken;
                const ansiClasses = [
                    ...(a.classes || []),
                    ...(isTargetMatch && targetMatcher ? ['is-target', 'target-highlighter'] : [])
                ].filter(Boolean).join(' ');
                if (targetMatcher && !isTargetMatch && content.toLowerCase().includes(targetMatcher.value)) {
                    return renderTextWithTarget(content, idx, ansiClasses || undefined, a.style);
                }
                if (!shouldWrapWords) {
                    return <span key={idx} className={ansiClasses || undefined} style={a.style}>{renderTokenText(content, idx)}</span>;
                }
                const ansiWords = content.split(' ');
                if (ansiWords.length > 1) {
                    const baseWIdx = typeof idx === 'number' ? idx * 4 : 0;
                    let wordOffset = 0;
                    return (
                        <React.Fragment key={idx}>
                            {ansiWords.map((w, wi) => {
                                const currentWordOffset = wordOffset;
                                wordOffset += w.length + 1;
                                if (!w) {
                                    if (wi === ansiWords.length - 1) return null;
                                    return <span key={`sp-${wi}`}> </span>;
                                }
                                return (
                                    <React.Fragment key={`w-${wi}`}>
                                        <span
                                            className={`log-text-word${ansiClasses ? ` ${ansiClasses}` : ''}`}
                                            style={{ ...a.style, '--word-idx': baseWIdx + wi } as any}
                                        >
                                            {renderTokenText(w, idx, currentWordOffset, content)}
                                        </span>
                                        {wi < ansiWords.length - 1 ? ' ' : null}
                                    </React.Fragment>
                                );
                            })}
                        </React.Fragment>
                    );
                }
                return (
                    <span 
                        key={idx} 
                        className={`log-text-word${ansiClasses ? ` ${ansiClasses}` : ''}`}
                        style={{ ...a.style, '--word-idx': typeof idx === 'number' ? idx : 0 } as any}
                    >
                        {renderTokenText(content, idx)}
                    </span>
                );
            
            case 'text':
            default:
                const textToken = token as TextToken;
                const textClasses = [
                    ...(textToken.classes || []),
                    ...(isTargetMatch && targetMatcher ? ['is-target', 'target-highlighter'] : [])
                ].filter(Boolean).join(' ');
                if (targetMatcher && !isTargetMatch && content.toLowerCase().includes(targetMatcher.value)) {
                    return renderTextWithTarget(content, idx, textClasses || undefined, textToken.style);
                }
                if (!shouldWrapWords) {
                    return <span key={idx} className={textClasses || undefined} style={textToken.style}>{renderTokenText(content, idx)}</span>;
                }
                const textWords = content.split(' ');
                if (textWords.length > 1) {
                    const baseWIdx = typeof idx === 'number' ? idx * 4 : 0;
                    let wordOffset = 0;
                    return (
                        <React.Fragment key={idx}>
                            {textWords.map((w, wi) => {
                                const currentWordOffset = wordOffset;
                                wordOffset += w.length + 1;
                                if (!w) {
                                    if (wi === textWords.length - 1) return null;
                                    return <span key={`sp-${wi}`}> </span>;
                                }
                                return (
                                    <React.Fragment key={`w-${wi}`}>
                                        <span
                                            className={`log-text-word${textClasses ? ` ${textClasses}` : ''}`}
                                            style={{ ...textToken.style, '--word-idx': baseWIdx + wi } as any}
                                        >
                                            {renderTokenText(w, idx, currentWordOffset, content)}
                                        </span>
                                        {wi < textWords.length - 1 ? ' ' : null}
                                    </React.Fragment>
                                );
                            })}
                        </React.Fragment>
                    );
                }
                return (
                    <span 
                        key={idx} 
                        className={`log-text-word${textClasses ? ` ${textClasses}` : ''}`}
                        style={{ ...textToken.style, '--word-idx': typeof idx === 'number' ? idx : 0 } as any}
                    >
                        {renderTokenText(content, idx)}
                    </span>
                );
        }
    };

    if (propCategoryAxes?.family === 'room' && !disableRoomInline) {
        const context = propMetadata?.context || tokens.map(token => token.content).join('').trim();
        const categoryColor = resolvedRoomColor;
        const wrapperProps: any = {
            className: 'inline-btn room-name-inline',
            'data-id': propMetadata?.id || `room:${context.toLowerCase()}`,
            'data-cmd': propMetadata?.cmd || propCategoryAxes.categoryId,
            'data-context': context,
            'data-category': propCategoryAxes.categoryId,
            'data-inline-category': propCategoryAxes.categoryId,
            'data-action': propMetadata?.action || 'menu',
            'data-targetable': 'false',
            style: {
                '--glow-color': categoryColor,
                color: categoryColor ? 'var(--glow-color)' : undefined,
                fontWeight: 'bold',
            } as React.CSSProperties,
        };

        return (
            <span {...wrapperProps}>
                {tokens.map((token, idx) => {
                    if (token.type === 'ansi') {
                        const a = token as AnsiToken;
                        return <span key={idx} style={a.style}>{a.content}</span>;
                    }
                    return <span key={idx}>{token.content}</span>;
                })}
            </span>
        );
    }

    if (splitFirstWord && settings.isTextRevealEnabled) {
        let firstWordTokenFound = false;
        const firstWordNodes: React.ReactNode[] = [];
        const remainingNodes: React.ReactNode[] = [];

        for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i];
            
            if (firstWordTokenFound) {
                remainingNodes.push(renderToken(token, i));
                continue;
            }

            const content = token.content;
            if (!content) {
                continue;
            }

            const match = content.match(/\s/);
            if (match && match.index !== undefined) {
                const firstPart = content.substring(0, match.index);
                const secondPart = content.substring(match.index);

                if (firstPart.trim().length > 0) {
                    firstWordNodes.push(renderToken(token, i, firstPart));
                    firstWordTokenFound = true;
                    if (secondPart) {
                        remainingNodes.push(renderToken(token, `remaining-${i}`, secondPart));
                    }
                } else {
                    const nonWsMatch = content.match(/\S/);
                    if (nonWsMatch && nonWsMatch.index !== undefined) {
                        const nextWsMatch = content.substring(nonWsMatch.index).match(/\s/);
                        if (nextWsMatch && nextWsMatch.index !== undefined) {
                            const actualSpaceIdx = nonWsMatch.index + nextWsMatch.index;
                            const firstPart = content.substring(0, actualSpaceIdx);
                            const secondPart = content.substring(actualSpaceIdx);

                            firstWordNodes.push(renderToken(token, i, firstPart));
                            firstWordTokenFound = true;
                            if (secondPart) {
                                remainingNodes.push(renderToken(token, `remaining-${i}`, secondPart));
                            }
                        } else {
                            firstWordNodes.push(renderToken(token, i));
                            firstWordTokenFound = true;
                        }
                    } else {
                        firstWordNodes.push(renderToken(token, i));
                    }
                }
            } else {
                if (content.trim().length > 0) {
                    firstWordNodes.push(renderToken(token, i));
                    firstWordTokenFound = true;
                } else {
                    firstWordNodes.push(renderToken(token, i));
                }
            }
        }

        return (
            <>
                <span className="first-word-static">{firstWordNodes}</span>
                {remainingNodes.length > 0 && settings.isTextRevealEnabled && (
                    <span className="remaining-reveal-animated">{remainingNodes}</span>
                )}
                {remainingNodes.length > 0 && !settings.isTextRevealEnabled && remainingNodes}
            </>
        );
    }

    if (disableRoomInline) {
        return (
            <span className="room-title-text">
                {tokens.map((token, idx) => renderToken(token, idx))}
            </span>
        );
    }

    return (
        <>
            {tokens.map((token, idx) => renderToken(token, idx))}
        </>
    );
};
