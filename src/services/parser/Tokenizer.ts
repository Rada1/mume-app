/**
 * @file Tokenizer.ts
 * @description AI-Native, Tag-Aware Tokenizer for MUME XML mode.
 * Replaces complex regex-matching with reliable server-side tagging.
 * Supports ANSI colors and nested XML entities (NPC, Player, Object, Room).
 */

import type React from 'react';
import { Token, EntityToken, AnsiToken, TextToken, UrlToken, InlineCategoryConfig, GmcpOccupant } from '../../types';
import { getOccupantCommandKeyword } from '../../utils/occupantKeywordUtils';
import { toCategoryId } from '../../utils/inlineActionModel';
import { extractMumeKeyword } from '../../utils/gameUtils';
import { ANSI_PALETTE, isAnsiGreenColor, stripNonSgrAnsiSequences } from '../../utils/ansi';
import { parseExitTokenInfo, tokenizeExitTextSegment } from '../../utils/exitInlineUtils';
import { sanitizeMumeLinkHref } from '../../utils/mumeLinkXml';

export interface TokenizerContext {
    target?: string | null;
    buttons?: any[]; // Custom user highlights
    registeredPlayers?: string[]; // Names of players to highlight in text
    currentOccupants?: GmcpOccupant[];
    roomNpcs?: GmcpOccupant[];
    activeGroupMembers?: unknown[];
    roomItems?: GmcpOccupant[];
    discoveredItems?: GmcpOccupant[];
    selectedObjectIds?: Set<string>;
    inlineCategories?: InlineCategoryConfig[];
    npcColor?: string;
    playerColor?: string;
    objectColor?: string;
    roomColor?: string;
    parent?: string | null;
}

export class Tokenizer {
    private static readonly KNOWN_XML_TAGS = new Set([
        'room', 'name', 'description', 'character', 'player', 'object', 'header', 'enemy',
        'exit', 'prompt', 'movement', 'magic', 'para', 'item', 'terrain', 'exits',
        'weather', 'achievement', 'gratuitous', 'move_in', 'move_out', 'social',
        'emote', 'narrate', 'pray', 'say', 'shout', 'song', 'tell', 'yell',
        'hit', 'damage', 'avoid_damage', 'miss', 'code', 'em', 'status', 
        'highlight', 'familiar', 'snoop', 'xml', 'link'
    ]);

    // Stateful Context for cross-line persistence
    private currentLocation: string = 'room';
    private currentParent: string | null = null;
    private currentStyle: React.CSSProperties = {};
    private occupantMatchCounts: Record<string, number> = {};
    private pendingEquipmentSlot = false;
    private pendingEquipmentText = '';
    private pendingEquipmentStyle: React.CSSProperties = {};

    // Cache for occupant regex
    private cachedOccupants: any[] = [];
    private cachedCandidates: { occupant: any; pattern: string }[] = [];
    private cachedPattern: RegExp | null = null;

    private static instance: Tokenizer | null = null;

    public static getInstance(): Tokenizer {
        if (!this.instance) {
            this.instance = new Tokenizer();
        }
        return this.instance;
    }

    public static tokenize(textRaw: string, context: TokenizerContext, initialLoc?: string): Token[] {
        const tokenizer = this.getInstance();
        tokenizer.reset(initialLoc || 'room');
        return tokenizer.tokenize(textRaw, context, initialLoc);
    }

    public reset(loc: string = 'room') {
        this.currentLocation = loc;
        this.currentParent = null;
        this.currentStyle = {};
        this.pendingEquipmentSlot = false;
        this.pendingEquipmentText = '';
        this.pendingEquipmentStyle = {};
    }

    public resetOccupantMatches() {
        this.occupantMatchCounts = {};
    }

    /**
     * Main entry point for tokenizing game output.
     * Parses mixed ANSI and XML tags into a unified AST.
     */
    public tokenize(textRaw: string, context: TokenizerContext, initialLoc?: string, preserveOccupantMatches: boolean = false): Token[] {
        if (initialLoc) {
            this.currentLocation = initialLoc;
        }
        if (!preserveOccupantMatches) {
            this.resetOccupantMatches();
        }
        const tokens: Token[] = [];
        const textToScan = this.normalizeEscapedXmlDelimiters(stripNonSgrAnsiSequences(textRaw));
        
        // Entity Tracking
        let activeEntity: {
            tag: string;
            kind: 'npc' | 'player' | 'object' | 'room' | 'exit' | 'none';
            metadata: any;
            content: string;
            style: React.CSSProperties;
            isMagic?: boolean;
            stack?: string[];
        } | null = null;
        
        let activeLink: {
            href: string;
            content: string;
            style: React.CSSProperties;
            isMagic?: boolean;
        } | null = null;

        const emitLink = (link: { href: string; content: string; style: React.CSSProperties; isMagic?: boolean }) => {
            if (!link.content) return;
            const classes = link.isMagic ? ['magic-text'] : undefined;
            tokens.push({
                type: 'url',
                content: link.content,
                href: link.href,
                ...(Object.keys(link.style).length > 0 ? { style: { ...link.style } } : {}),
                ...(classes ? { classes } : {})
            } as UrlToken);
        };
        
        // Active tag stack for nested classification
        const tagStack: string[] = [];

        // Scanner for XML tags and ANSI codes
        const scanner = /<(\/?[a-zA-Z0-9\-_]+)([^>]*?)\/?>|\x1b\[[0-9;]*m/g;
        let match;
        let lastIndex = 0;

        while ((match = scanner.exec(textToScan)) !== null) {
            const [fullMatch, tagName, attributes] = match;

            if (match.index > lastIndex) {
                const content = textToScan.substring(lastIndex, match.index);
                if (activeLink && !activeEntity) {
                    activeLink.content += this.decodeEntities(content);
                    activeLink.isMagic = activeLink.isMagic || tagStack.includes('magic');
                } else {
                    const tokenStart = tokens.length;
                    const inExitTag = tagStack.some(tag => tag === 'exit' || tag === 'exits');
                    const exitTokens = inExitTag && !activeEntity
                        ? tokenizeExitTextSegment(this.decodeEntities(content), this.currentStyle, tagStack.includes('magic'))
                        : null;
                    if (exitTokens) {
                        tokens.push(...exitTokens);
                    } else {
                        this.handleText(content, tokens, this.currentStyle, activeEntity, context, tagStack.includes('magic'));
                        if (inExitTag) {
                            this.markExitXmlText(tokens, tokenStart);
                        }
                    }
                }
            }
            lastIndex = scanner.lastIndex;

            if (fullMatch.startsWith('\x1b')) {
                this.currentStyle = this.applyAnsi(fullMatch, this.currentStyle);
                if (activeEntity && activeEntity.content.trim().length === 0) {
                    activeEntity.style = { ...this.currentStyle };
                }
                if (activeLink && activeLink.content.trim().length === 0) {
                    activeLink.style = { ...this.currentStyle };
                }
            } else if (tagName) {
                const isClosing = tagName.startsWith('/');
                const baseName = (isClosing ? tagName.substring(1) : tagName).toLowerCase();
                
                if (Tokenizer.KNOWN_XML_TAGS.has(baseName)) {
                    if (isClosing) {
                        if (baseName === 'link' && activeLink) {
                            emitLink(activeLink);
                            activeLink = null;
                        }
                        if (activeEntity && activeEntity.tag.toLowerCase() === baseName) {
                            this.emitEntity(activeEntity, tokens, context);
                            activeEntity = null;
                        }
                        const idx = tagStack.lastIndexOf(baseName);
                        if (idx !== -1) tagStack.splice(idx, 1);
                    } else {
                        const metadata = this.parseAttributes(attributes);
                        const kind = this.determineKind(baseName, tagStack);

                        // --- STATE MACHINE: Update Context ---
                        if (baseName === 'prompt' || baseName === 'room') {
                            this.currentLocation = 'room';
                            this.currentParent = null;
                        }

                        if (baseName === 'link' && !activeEntity && !fullMatch.endsWith('/>')) {
                            const safeHref = sanitizeMumeLinkHref(metadata.href);
                            if (safeHref) {
                                if (activeLink) emitLink(activeLink);
                                activeLink = {
                                    href: safeHref,
                                    content: '',
                                    style: { ...this.currentStyle },
                                    isMagic: tagStack.includes('magic'),
                                };
                            }
                        } else if (kind !== 'none') {
                            if (!activeEntity) {
                                activeEntity = { 
                                    tag: baseName, 
                                    kind, 
                                    metadata, 
                                    content: '', 
                                    style: { ...this.currentStyle },
                                    isMagic: tagStack.includes('magic'),
                                    stack: [...tagStack]
                                };
                            } else if (kind === 'player' && activeEntity.kind === 'npc') {
                                activeEntity.kind = 'player';
                                if (metadata) {
                                    activeEntity.metadata = { ...(activeEntity.metadata || {}), ...metadata };
                                }
                            }
                        }
                        
                        if (!fullMatch.endsWith('/>')) {
                            tagStack.push(baseName);
                        }
                    }
                } else {
                    if (!this.isPresentationOnlyTag(fullMatch)) {
                        if (activeLink && !activeEntity) {
                            activeLink.content += this.decodeEntities(fullMatch);
                        } else {
                            const tokenStart = tokens.length;
                            this.handleText(fullMatch, tokens, this.currentStyle, activeEntity, context, tagStack.includes('magic'));
                            if (tagStack.some(tag => tag === 'exit' || tag === 'exits')) {
                                this.markExitXmlText(tokens, tokenStart);
                            }
                        }
                    }
                }
            }
        }

        if (lastIndex < textToScan.length) {
            const tail = textToScan.substring(lastIndex);
            if (activeLink && !activeEntity) {
                activeLink.content += this.decodeEntities(tail);
            } else {
                const tokenStart = tokens.length;
                const inExitTag = tagStack.some(tag => tag === 'exit' || tag === 'exits');
                const exitTokens = inExitTag && !activeEntity
                    ? tokenizeExitTextSegment(this.decodeEntities(tail), this.currentStyle, tagStack.includes('magic'))
                    : null;
                if (exitTokens) {
                    tokens.push(...exitTokens);
                } else {
                    this.handleText(tail, tokens, this.currentStyle, activeEntity, context, tagStack.includes('magic'));
                    if (inExitTag) {
                        this.markExitXmlText(tokens, tokenStart);
                    }
                }
            }
        }
        
        this.flushPendingEquipment(tokens, true);
        if (activeLink) emitLink(activeLink);
        if (activeEntity) this.emitEntity(activeEntity, tokens, context);

        return tokens;
    }

    private normalizeEscapedXmlDelimiters(text: string): string {
        if (!text || !/&(?:lt|gt);/i.test(text)) return text;
        return text
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>');
    }

    private isPresentationOnlyTag(tag: string): boolean {
        return false;
    }

    private decodeEntities(text: string): string {
        if (!text) return "";
        return text
            .replace(/&gt;/gi, '>')
            .replace(/&lt;/gi, '<')
            .replace(/&amp;/gi, '&')
            .replace(/&quot;/gi, '"')
            .replace(/&apos;/gi, "'");
    }

    private handleText(
        content: string, 
        tokens: Token[], 
        style: React.CSSProperties, 
        activeEntity: any,
        context?: TokenizerContext,
        isMagicText: boolean = false
    ) {
        let decoded = this.decodeEntities(content);
        const lower = decoded.toLowerCase();

        // --- STATE MACHINE: Context Inference (Handles both tagged and plain text headers) ---
        if (lower.includes('you stop using')) this.currentLocation = 'carried';
        else if (lower.includes('you wear') || lower.includes('you wield') || lower.includes('you start using')) this.currentLocation = 'worn';
        else if (lower.includes('carrying')) this.currentLocation = 'carried';
        else if (lower.includes('using') || lower.includes('equipped')) this.currentLocation = 'worn';
        else if (lower.includes('contents')) this.currentLocation = 'container';
        else if (lower.includes('obvious exits')) this.currentLocation = 'room';

        if (activeEntity) {
            // MUME sometimes tags only the noun, leaving its leading article outside
            // the tag. Keep that article as text instead of turning "a" into a
            // separate equipment object.
            this.flushPendingEquipment(tokens, false);
            activeEntity.content += decoded;
            activeEntity.isMagic = activeEntity.isMagic || isMagicText;
            return;
        }

        // Equipment command output uses visible slot markers rather than <object> tags,
        // e.g. "<wielded> a sword". Preserve the marker, then promote its item text to
        // the same worn-object entity used by the character drawer. Markers and the item
        // often arrive in separate ANSI spans, so keep a small per-line state flag.
        if (this.currentLocation === 'worn' && this.isEquipmentSlotMarker(decoded)) {
            this.pendingEquipmentSlot = true;
            this.pushText(decoded, tokens, style, isMagicText);
            return;
        }

        if (this.currentLocation === 'worn' && this.pendingEquipmentSlot && decoded) {
            const leadingWhitespace = this.pendingEquipmentText ? '' : (decoded.match(/^\s+/)?.[0] || '');
            if (leadingWhitespace) {
                this.pushText(leadingWhitespace, tokens, style, isMagicText);
                decoded = decoded.slice(leadingWhitespace.length);
            }
            if (!decoded) return;
            if (!this.pendingEquipmentText) {
                this.pendingEquipmentStyle = { ...style };
            }
            this.pendingEquipmentText += decoded;
            return;
        }

        const occupantTokens = this.tokenizeKnownOccupants(decoded, context, style);
        if (occupantTokens) {
            tokens.push(...(isMagicText ? this.markMagicTextTokens(occupantTokens) : occupantTokens));
            return;
        }

        const players = context?.registeredPlayers || [];
        if (players.length > 0) {
            const validNames = players.filter(n => n.length > 2);
            if (validNames.length > 0) {
                const namePattern = `(${validNames.map(n => this.escapeRegExp(n)).join('|')})`;
                const nameRegex = new RegExp(namePattern, 'gi');
                
                let lastIdx = 0;
                let m;
                while ((m = nameRegex.exec(decoded)) !== null) {
                    const playerName = m[1];
                    const startIdx = m.index;
                    const endIdx = nameRegex.lastIndex;

                    const prevChar = startIdx > 0 ? decoded[startIdx - 1] : '';
                    const nextChar = endIdx < decoded.length ? decoded[endIdx] : '';
                    const isLetter = (c: string) => /[a-zA-Z\xC0-\u024F]/.test(c);
                    
                    if (isLetter(prevChar) || isLetter(nextChar)) continue;

                    if (startIdx > lastIdx) {
                        this.pushText(decoded.substring(lastIdx, startIdx), tokens, style, isMagicText);
                    }
                    
                    const metadata: any = {
                        kind: 'all',
                        category: 'cat-ally',
                        context: playerName,
                        location: 'none',
                        action: 'menu',
                        extraClasses: isMagicText ? ['magic-text'] : undefined
                    };

                    if (context.playerColor) {
                        metadata.glowColor = context.playerColor;
                    }

                    tokens.push({
                        type: 'entity',
                        content: playerName,
                        entityId: playerName.toLowerCase(),
                        metadata
                    } as EntityToken);
                    
                    lastIdx = endIdx;
                }
                
                if (lastIdx < decoded.length) {
                    this.pushText(decoded.substring(lastIdx), tokens, style, isMagicText);
                }
                return;
            }
        }

        this.pushText(decoded, tokens, style, isMagicText);
    }

    private isEquipmentSlotMarker(content: string): boolean {
        return /^<\s*(?:wielded(?:\s+[^>]*)?|held in (?:weapon|shield|both) hands?|used (?:as light|with both hands)|worn (?:as|on|about|across|around))\b[^>]*>\s*$/i.test(content);
    }

    private flushPendingEquipment(tokens: Token[], asEntity: boolean) {
        if (!this.pendingEquipmentSlot) return;

        const content = this.pendingEquipmentText;
        const style = this.pendingEquipmentStyle;
        this.pendingEquipmentSlot = false;
        this.pendingEquipmentText = '';
        this.pendingEquipmentStyle = {};

        if (!content) return;
        if (!asEntity) {
            this.pushText(content, tokens, style);
            return;
        }

        const context = extractMumeKeyword(content) || content.trim();
        const entityId = `equipment-${context.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

        tokens.push({
            type: 'entity',
            content,
            entityId,
            metadata: {
                kind: 'object',
                category: 'cat-worn-object',
                context,
                location: 'worn',
                action: 'menu',
                style: { ...style }
            }
        } as EntityToken);
    }

    private tokenizeKnownOccupants(
        decoded: string,
        context: TokenizerContext | undefined,
        style: React.CSSProperties
    ): Token[] | null {
        const occupants = context?.currentOccupants || [];

        // Use cache if occupants haven't changed (reference check should be sufficient for most cases
        // given how context is created in useTelnet, but we'll do a shallow array check to be safe)
        let isCacheValid = false;
        if (this.cachedOccupants.length === occupants.length) {
            isCacheValid = true;
            for (let i = 0; i < occupants.length; i++) {
                if (occupants[i] !== this.cachedOccupants[i]) {
                    isCacheValid = false;
                    break;
                }
            }
        }

        if (!isCacheValid) {
            this.cachedOccupants = [...occupants];
            const validTypes = new Set(['ally', 'enemy', 'neutral', 'npc', 'mount']);
            this.cachedCandidates = occupants
                .filter(o => o.type && validTypes.has(o.type.toLowerCase()))
                .flatMap(o => this.getOccupantPatterns(o).map(pattern => ({ occupant: o, pattern })))
                .sort((a, b) => b.pattern.length - a.pattern.length);

            if (this.cachedCandidates.length === 0) {
                this.cachedPattern = null;
            } else {
                const escaped = this.cachedCandidates.map(c => this.escapeRegExp(c.pattern));
                this.cachedPattern = new RegExp(`(?:^|[^a-zA-Z0-9\\u00C0-\\u00FF])(${escaped.join('|')})(?=[^a-zA-Z0-9\\u00C0-\\u00FF]|$)`, 'gi');
            }
        }

        if (!this.cachedPattern || this.cachedCandidates.length === 0) return null;

        const out: Token[] = [];
        let lastIdx = 0;
        let matched = false;
        let match;

        // Reset lastIndex because RegExp is cached and stateful
        this.cachedPattern.lastIndex = 0;

        while ((match = this.cachedPattern.exec(decoded)) !== null) {
            const matchContent = match[0];
            const content = match[1];

            // Adjust start index if the match includes a preceding boundary character
            const startIdx = match.index + (matchContent.length > content.length ? 1 : 0);

            const candidate = this.resolveOccupantCandidate(this.cachedCandidates, content, occupants);
            if (!candidate) continue;

            if (startIdx > lastIdx) {
                this.pushText(decoded.substring(lastIdx, startIdx), out, style);
            }

            const gmcpType = candidate.occupant.type!.toLowerCase();
            const commandTarget = this.getOccupantCommandTarget(candidate.occupant, content, occupants);
            const isNpc = gmcpType === 'npc' || gmcpType === 'mount';
            out.push({
                type: 'entity',
                content,
                entityId: String(candidate.occupant.id ?? `auto-${content.toLowerCase().replace(/[^a-z0-9]/g, '-')}`),
                metadata: {
                    kind: gmcpType === 'npc' || gmcpType === 'mount' ? 'npc' : gmcpType === 'enemy' ? 'enemy' : gmcpType === 'neutral' ? 'neutral' : gmcpType === 'ally' ? 'ally' : 'player',
                    isNpc,
                    category: toCategoryId(gmcpType) || 'cat-npc',
                    context: commandTarget,
                    location: 'room',
                    action: 'menu',
                    style,
                    occupantId: candidate.occupant.id
                }
            } as EntityToken);

            lastIdx = startIdx + content.length;
            this.cachedPattern.lastIndex = lastIdx; // Update lastIndex to continue after match
            matched = true;
        }

        if (!matched) return null;
        if (lastIdx < decoded.length) {
            this.pushText(decoded.substring(lastIdx), out, style);
        }
        return out;
    }

    private getOccupantPatterns(occupant: GmcpOccupant): string[] {
        return [occupant.name, occupant.short, occupant.keyword]
            .filter((value): value is string => !!value && value.trim().length > 1)
            .map(value => value.trim());
    }

    private getBaseCommandKeyword(occupant: GmcpOccupant, fallback: string): string {
        return getOccupantCommandKeyword(occupant, fallback);
    }

    private getMatchingOccupants(occupants: GmcpOccupant[], target: GmcpOccupant, fallback: string): GmcpOccupant[] {
        const base = this.getBaseCommandKeyword(target, fallback);
        return occupants.filter(occupant => this.getBaseCommandKeyword(occupant, fallback) === base);
    }

    private getOccupantCommandTarget(occupant: GmcpOccupant, fallback: string, occupants: GmcpOccupant[]): string {
        const base = this.getBaseCommandKeyword(occupant, fallback);
        const matching = this.getMatchingOccupants(occupants, occupant, fallback);
        const index = matching.findIndex(entry => String(entry.id) === String(occupant.id));
        return matching.length > 1 && index >= 0 ? `${index + 1}.${base}` : base;
    }

    private resolveOccupantCandidate(
        candidates: Array<{ occupant: GmcpOccupant; pattern: string }>,
        content: string,
        occupants: GmcpOccupant[]
    ): { occupant: GmcpOccupant; pattern: string } | undefined {
        const exact = candidates.filter(c => c.pattern.toLowerCase() === content.toLowerCase());
        if (exact.length === 0) return undefined;

        const base = this.getBaseCommandKeyword(exact[0].occupant, content);
        const sameTarget = occupants.filter(occupant => this.getBaseCommandKeyword(occupant, content) === base);
        const used = this.occupantMatchCounts[base] || 0;
        const occupant = sameTarget[used] || sameTarget[sameTarget.length - 1] || exact[0].occupant;
        this.occupantMatchCounts[base] = used + 1;
        return exact.find(c => String(c.occupant.id) === String(occupant.id)) || { occupant, pattern: content };
    }

    private stripOccupantMarkers(value: string): string {
        return value.trim().replace(/^[\*\-]+|[\*\-]+$/g, '').trim().toLowerCase();
    }

    private resolveXmlOccupant(xmlId: string | null, content: string, occupants: GmcpOccupant[]): GmcpOccupant | undefined {
        if (xmlId) return occupants.find(o => String(o.id) === xmlId);

        const lowerContent = this.stripOccupantMarkers(content).replace(/-/g, ' ');
        const matches = occupants.filter(occupant => {
            const names = [occupant.name, occupant.short, occupant.keyword]
                .filter((value): value is string => !!value)
                .map(value => this.stripOccupantMarkers(value).replace(/-/g, ' '));
            return names.some(name => name && (` ${lowerContent} `.includes(` ${name} `)
                || ` ${name} `.includes(` ${lowerContent} `)));
        });
        if (matches.length === 0) return undefined;

        const base = this.getBaseCommandKeyword(matches[0], content);
        const sameTarget = occupants.filter(occupant => this.getBaseCommandKeyword(occupant, content) === base);
        const used = this.occupantMatchCounts[base] || 0;
        const occupant = sameTarget[used] || sameTarget[sameTarget.length - 1] || matches[0];
        this.occupantMatchCounts[base] = used + 1;
        return occupant;
    }

    private escapeRegExp(value: string): string {
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    private pushText(content: string, tokens: Token[], style: React.CSSProperties, isMagicText: boolean = false) {
        if (!content) return;
        const classes = [
            ...(isAnsiGreenColor(style.color) ? ['ansi-green-highlight'] : []),
            ...(isMagicText ? ['magic-text'] : [])
        ];
        if (Object.keys(style).length > 0) {
            tokens.push({
                type: 'ansi',
                content,
                classes: classes.length > 0 ? classes : undefined,
                style: { ...style }
            } as AnsiToken);
        } else {
            tokens.push({ type: 'text', content, classes: classes.length > 0 ? classes : undefined } as TextToken);
        }
    }

    private markExitXmlText(tokens: Token[], startIndex: number) {
        tokens.slice(startIndex).forEach(token => {
            if (token.type !== 'text' && token.type !== 'ansi') return;
            token.classes = [...new Set([...(token.classes || []), 'exit-xml-text'])];
        });
    }

    private markMagicTextTokens(tokens: Token[]): Token[] {
        return tokens.map(token => {
            if (token.type === 'entity') {
                const extraClasses = token.metadata?.extraClasses || [];
                return {
                    ...token,
                    metadata: {
                        ...token.metadata,
                        extraClasses: extraClasses.includes('magic-text') ? extraClasses : [...extraClasses, 'magic-text']
                    }
                };
            }
            if (token.type === 'ansi' || token.type === 'text') {
                const classes = token.classes || [];
                return { ...token, classes: classes.includes('magic-text') ? classes : [...classes, 'magic-text'] };
            }
            return token;
        });
    }

    private emitEntity(activeEntity: any, tokens: Token[], context: TokenizerContext) {
        let { kind, metadata, content } = activeEntity;
        if (!content.trim()) return;

        let category = 'none';
        if (kind === 'player') category = 'cat-ally';
        else if (kind === 'enemy') category = 'cat-enemy';
        else if (kind === 'npc') category = 'cat-npc';
        else if (kind === 'object') {
            if (this.currentLocation === 'carried') category = 'cat-inventory-object';
            else if (this.currentLocation === 'worn') category = 'cat-worn-object';
            else if (this.currentLocation === 'container') category = 'cat-container-item';
            else category = 'cat-room-object';
        }
        else if (kind === 'room') category = 'cat-room';
        else if (kind === 'exit') category = 'cat-exit';

        if (metadata.type) {
            const t = metadata.type.toLowerCase();
            if (t === 'enemy' || t === 'ally' || t === 'neutral' || t === 'npc') {
                kind = t;
            }
            // Resolve via alias map; NPC subtypes (shopkeeper, innkeeper, etc.) fall back to cat-npc
            category = toCategoryId(t) || toCategoryId(`inline-${t}`) || 'cat-npc';
        }

        // Text-marker fallback when no explicit type attribute is present:
        // *name* → enemy, -name- → neutral. MUME often wraps the desc this way.
        if (!metadata.type && (kind === 'npc' || kind === 'player' || kind === 'ally')) {
            const trimmed = content.trim();
            if (/^\*.+\*$/.test(trimmed)) {
                kind = 'enemy';
                category = 'cat-enemy';
            } else if (/^-.+-$/.test(trimmed)) {
                kind = 'neutral';
                category = 'cat-neutral';
            }
        }

        // --- Room Context Override ---
        // If we are explicitly within a <room> tag (check stack or current context), 
        // the user wants these to be room buttons.
        if (activeEntity.tag === 'name' && activeEntity.stack?.includes('room')) {
            category = 'cat-room';
        }

        // Colors are resolved at render time by TokenRenderer via getInlineGlowColor,
        // so we do not embed a glowColor here. The exception is who-list entities,
        // which are handled in their own branch above with an explicit glowColor.
        const glowColor = undefined;

        // For character entities, resolve the command keyword from GMCP occupant data.
        // MUME's XML may tag a race/title word (e.g. "Noldo") rather than the actual
        // character name ("Elletestmage"). The GMCP name is the canonical keyword.
        let resolvedContext = content;
        let resolvedEntityId = metadata.id || `auto-${content.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
        let exitDoorMeta: { hasDoor?: boolean; isClosed?: boolean; extraClasses?: string[] } = {};
        if (kind === 'exit') {
            const exitInfo = parseExitTokenInfo(content, metadata.dir);
            if (exitInfo) {
                resolvedContext = exitInfo.shortDir;
                resolvedEntityId = `room-exit:${exitInfo.shortDir}`;
                exitDoorMeta = {
                    ...(exitInfo.hasDoor !== undefined ? { hasDoor: exitInfo.hasDoor } : {}),
                    ...(exitInfo.isClosed !== undefined ? { isClosed: exitInfo.isClosed } : {}),
                    extraClasses: [...new Set([...(metadata.extraClasses || []), 'exit-inline-btn'])]
                };
            }
        }
        const isCharacterKind = kind === 'player' || kind === 'npc' || kind === 'ally' || kind === 'enemy' || kind === 'neutral';
        if (isCharacterKind && context.currentOccupants?.length) {
            // Resolve GMCP occupant using ID first (unambiguous), then GMCP name.
            // MUME XML tags may carry an id attribute that maps directly to Room.Chars id.
            // If not, match whole words so "slave" cannot identify a "slavemaster".
            const xmlId = metadata.id != null ? String(metadata.id) : null;
            const matched = this.resolveXmlOccupant(xmlId, content, context.currentOccupants);
            if (matched) {
                resolvedContext = this.getOccupantCommandTarget(matched, content, context.currentOccupants);
                resolvedEntityId = String(matched.id ?? resolvedEntityId);
            }
        }

        tokens.push({
            type: 'entity',
            content,
            entityId: resolvedEntityId,
            metadata: {
                kind,
                category,
                isNpc: kind === 'npc' || activeEntity.kind === 'npc',
                context: resolvedContext,
                location: this.currentLocation,
                parent: context.parent || this.currentParent,
                action: 'menu',
                style: activeEntity.style,
                glowColor,
                occupantId: resolvedEntityId,
                ...metadata,
                ...exitDoorMeta,
                ...(activeEntity.isMagic ? {
                    extraClasses: [...new Set([...(exitDoorMeta.extraClasses || metadata.extraClasses || []), 'magic-text'])]
                } : {})
            }
        } as EntityToken);

        if (activeEntity.tag === 'header' && activeEntity.kind === 'object') {
            this.currentParent = content;
        }
    }

    private parseAttributes(attrStr: string): any {
        const attrs: any = {};
        const attrRegex = /([a-zA-Z0-9\-]+)=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
        let match;
        while ((match = attrRegex.exec(attrStr)) !== null) {
            const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
            attrs[match[1]] = this.decodeEntities(rawValue);
        }
        return attrs;
    }

    private determineKind(tag: string, stack: string[]): any {
        const lowerTag = tag.toLowerCase();
        const fullStack = [...stack.map(s => s.toLowerCase()), lowerTag];

        if (fullStack.includes('enemy')) return 'enemy';
        if (fullStack.includes('character')) {
            return fullStack.includes('player') ? 'player' : 'npc';
        }
        if (fullStack.includes('player')) return 'player';
        if (fullStack.includes('object')) return 'object';
        if (lowerTag === 'name' && fullStack.includes('room')) return 'room';
        if (lowerTag === 'exit') return 'exit';

        return 'none';
    }

    private applyAnsi(ansiMatch: string, style: React.CSSProperties): React.CSSProperties {
        const codesStr = ansiMatch.substring(2, ansiMatch.length - 1);
        const codes = codesStr === '' ? ['0'] : codesStr.split(';');
        const newStyle = { ...style };
        const colors = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

        for (let i = 0; i < codes.length; i++) {
            const code = parseInt(codes[i], 10);
            if (code === 0) {
                Object.keys(newStyle).forEach(key => delete (newStyle as Record<string, unknown>)[key]);
            } else if (code === 1) {
                newStyle.fontWeight = 'bold';
            } else if (code === 3) {
                newStyle.fontStyle = 'italic';
            } else if (code === 4) {
                newStyle.textDecoration = 'underline';
            } else if (code === 7) {
                const temp = newStyle.color;
                newStyle.color = newStyle.backgroundColor;
                newStyle.backgroundColor = temp;
            } else if (code === 22) {
                newStyle.fontWeight = 'normal';
            } else if (code === 23) {
                newStyle.fontStyle = 'normal';
            } else if (code === 24) {
                delete newStyle.textDecoration;
            } else if (code >= 30 && code <= 37) {
                newStyle.color = `var(--ansi-${colors[code - 30]})`;
            } else if (code === 39) {
                delete newStyle.color;
            } else if (code >= 40 && code <= 47) {
                newStyle.backgroundColor = `var(--ansi-${colors[code - 40]})`;
            } else if (code === 49) {
                delete newStyle.backgroundColor;
            } else if (code === 38 && codes[i+1] === '5' && codes[i+2]) {
                const paletteIndex = parseInt(codes[i + 2], 10);
                if (!Number.isNaN(paletteIndex) && ANSI_PALETTE[paletteIndex]) {
                    newStyle.color = ANSI_PALETTE[paletteIndex];
                }
                i += 2;
            } else if (code === 38 && codes[i+1] === '2' && codes[i+2] && codes[i+3] && codes[i+4]) {
                const r = parseInt(codes[i + 2], 10);
                const g = parseInt(codes[i + 3], 10);
                const b = parseInt(codes[i + 4], 10);
                if (![r, g, b].some(Number.isNaN)) {
                    newStyle.color = `rgb(${r},${g},${b})`;
                }
                i += 4;
            } else if (code === 48 && codes[i+1] === '5' && codes[i+2]) {
                const paletteIndex = parseInt(codes[i + 2], 10);
                if (!Number.isNaN(paletteIndex) && ANSI_PALETTE[paletteIndex]) {
                    newStyle.backgroundColor = ANSI_PALETTE[paletteIndex];
                }
                i += 2;
            } else if (code === 48 && codes[i+1] === '2' && codes[i+2] && codes[i+3] && codes[i+4]) {
                const r = parseInt(codes[i + 2], 10);
                const g = parseInt(codes[i + 3], 10);
                const b = parseInt(codes[i + 4], 10);
                if (![r, g, b].some(Number.isNaN)) {
                    newStyle.backgroundColor = `rgb(${r},${g},${b})`;
                }
                i += 4;
            } else if (code >= 90 && code <= 97) {
                newStyle.color = `var(--ansi-bright-${colors[code - 90]})`;
            } else if (code >= 100 && code <= 107) {
                newStyle.backgroundColor = `var(--ansi-bright-${colors[code - 100]})`;
            }
        }
        return newStyle;
    }
}
