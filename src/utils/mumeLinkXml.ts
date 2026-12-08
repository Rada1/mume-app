/**
 * @file mumeLinkXml.ts
 * @description Normalizes MUME XML <link> tags across wrapped lines and converts them to safe interactive links.
 */

import { escapeHtml } from './securityUtils';

// --- Types Section ---

export interface MumeLinkStreamState {
    pendingOpenTag: string | null;
    activeOpenTag: string | null;
}

// --- Constants Section ---

const SAFE_LINK_PROTOCOL = /^(?:https?:\/\/|mailto:)/i;
const MUME_HELP_URL_REGEX = /^https?:\/\/(?:www\.)?mume\.org\/help\/([^?#]+?)\/?(?:[?#].*)?$/i;
const TRAILING_INCOMPLETE_LINK_OPEN_REGEX = /<link(?:\s[^>]*)?$/i;
const LEADING_CLOSE_LINK_REGEX = /^((?:\x1b\[[0-9;]*m)*)<\/link> ?/i;
const LEADING_SPACE_ONLY_LINK_REGEX = /^((?:\x1b\[[0-9;]*m)*)<link\b[^>]*>\s+<\/link>/i;
const LINK_TAG_SCAN_REGEX = /<(\/?)link\b([^>]*)>/gi;
const ADJACENT_LINK_REGEX = /<link\b([^>]*)>([\s\S]*?)<\/link><link\b([^>]*)>([\s\S]*?)<\/link>/gi;
const ESCAPED_OR_RAW_LINK_REGEX = /(?:&lt;|<)link\b((?:(?!&gt;|>)[\s\S])*?)(?:&gt;|>)([\s\S]*?)(?:&lt;|<)\/link(?:&gt;|>)/gi;

// --- Stream Normalization Section ---

export const createMumeLinkStreamState = (): MumeLinkStreamState => ({
    pendingOpenTag: null,
    activeOpenTag: null,
});

export const resetMumeLinkStreamState = (state: MumeLinkStreamState): void => {
    state.pendingOpenTag = null;
    state.activeOpenTag = null;
};

const extractHrefFromAttributes = (rawAttrs: string): string | null => {
    const decodedAttrs = rawAttrs
        .replace(/&quot;/gi, '"')
        .replace(/&apos;|&#0?39;/gi, "'")
        .replace(/&amp;/gi, '&');
    const quoted = decodedAttrs.match(/\bhref\s*=\s*(["'])([^"']+)\1/i);
    if (quoted) return quoted[2];
    const unquoted = decodedAttrs.match(/\bhref\s*=\s*([^\s>]+)/i);
    return unquoted ? unquoted[1] : null;
};

const mergeAdjacentSameHrefLinks = (line: string): string => {
    let current = line;
    let previous = '';
    while (current !== previous) {
        previous = current;
        current = current.replace(ADJACENT_LINK_REGEX, (full, attrsA: string, bodyA: string, attrsB: string, bodyB: string) => {
            const hrefA = extractHrefFromAttributes(attrsA);
            const hrefB = extractHrefFromAttributes(attrsB);
            if (!hrefA || !hrefB || hrefA !== hrefB) return full;
            return `<link${attrsA}>${bodyA}${bodyB}</link>`;
        });
    }
    return current;
};

/**
 * Normalizes a single streamed line so line-wrapped MUME <link> tags become
 * complete, self-contained <link href="...">...</link> tags on each line.
 */
export const normalizeMumeLinkLine = (rawLine: string, state: MumeLinkStreamState): string => {
    const stripped = rawLine.replace(/\x1b\[[0-9;]*m/g, '');
    if (!stripped.trim()) {
        resetMumeLinkStreamState(state);
        return rawLine;
    }

    let line = rawLine;
    const hadPendingOpenTag = Boolean(state.pendingOpenTag);

    if (state.pendingOpenTag) {
        const needsSpace = !/\s$/.test(state.pendingOpenTag) && !/^\s/.test(line);
        line = `${state.pendingOpenTag}${needsSpace ? ' ' : ''}${line}`;
        state.pendingOpenTag = null;
    }

    if (state.activeOpenTag) {
        const leadingCloseMatch = line.match(LEADING_CLOSE_LINK_REGEX);
        if (leadingCloseMatch) {
            line = `${leadingCloseMatch[1]}${line.slice(leadingCloseMatch[0].length)}`;
            state.activeOpenTag = null;
        } else if (/<\/link>/i.test(line)) {
            line = `${state.activeOpenTag}${line}`;
            state.activeOpenTag = null;
        } else {
            line = `${state.activeOpenTag}${line}</link>`;
            return mergeAdjacentSameHrefLinks(line);
        }
    }

    const trailingIncomplete = line.match(TRAILING_INCOMPLETE_LINK_OPEN_REGEX);
    if (trailingIncomplete && trailingIncomplete.index !== undefined) {
        state.pendingOpenTag = trailingIncomplete[0].trimEnd();
        line = line.slice(0, trailingIncomplete.index);
    }

    if (hadPendingOpenTag && LEADING_SPACE_ONLY_LINK_REGEX.test(line)) {
        line = line.replace(LEADING_SPACE_ONLY_LINK_REGEX, '$1');
    }

    let lastOpenTag: string | null = null;
    let openDepth = 0;
    LINK_TAG_SCAN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LINK_TAG_SCAN_REGEX.exec(line)) !== null) {
        const isClosing = match[1] === '/';
        if (isClosing) {
            if (openDepth > 0) openDepth -= 1;
            if (openDepth === 0) lastOpenTag = null;
        } else {
            openDepth += 1;
            lastOpenTag = match[0];
        }
    }

    if (openDepth > 0 && lastOpenTag) {
        state.activeOpenTag = lastOpenTag;
        line = `${line}</link>`;
    }

    return mergeAdjacentSameHrefLinks(line);
};

export const normalizeMumeLinkText = (text: string): string => {
    if (!text || !text.toLowerCase().includes('link')) return text;
    const state = createMumeLinkStreamState();
    return text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(line => normalizeMumeLinkLine(line, state))
        .join('\n');
};

// --- URL & HTML Conversion Section ---

export const sanitizeMumeLinkHref = (rawHref?: string | null): string | null => {
    if (!rawHref) return null;
    const decoded = rawHref
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;|&#0?39;/gi, "'")
        .trim();
    if (!decoded || !SAFE_LINK_PROTOCOL.test(decoded)) return null;
    return decoded;
};

export const extractMumeHelpTopicFromUrl = (href?: string | null): string | null => {
    const safeHref = sanitizeMumeLinkHref(href);
    if (!safeHref) return null;
    const match = safeHref.match(MUME_HELP_URL_REGEX);
    if (!match) return null;
    let slug = match[1];
    try {
        slug = decodeURIComponent(slug);
    } catch {
        // Keep raw slug if URI decoding fails.
    }
    const topic = slug.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return topic || null;
};

export const buildMumeLinkTitle = (safeHref: string, helpTopic: string | null): string =>
    helpTopic ? `help ${helpTopic} (Ctrl+click to open ${safeHref})` : safeHref;

export const renderMumeLinkAnchorHtml = (rawHref: string | null | undefined, innerHtml: string): string => {
    const safeHref = sanitizeMumeLinkHref(rawHref);
    if (!safeHref) return innerHtml;
    const helpTopic = extractMumeHelpTopicFromUrl(safeHref);
    const title = buildMumeLinkTitle(safeHref, helpTopic);
    const helpAttr = helpTopic ? ` data-help-topic="${escapeHtml(helpTopic)}"` : '';
    return `<a class="mume-link" href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer"${helpAttr} title="${escapeHtml(title)}">${innerHtml}</a>`;
};

/**
 * Converts raw or escaped MUME <link href="...">...</link> tags inside an HTML
 * string into sanitized interactive <a> elements.
 */
export const convertMumeLinkTagsToHtml = (html: string): string => {
    if (!html || !/link/i.test(html)) return html;
    return html.replace(ESCAPED_OR_RAW_LINK_REGEX, (_match, rawAttrs: string, innerHtml: string) => {
        const href = extractHrefFromAttributes(rawAttrs);
        return renderMumeLinkAnchorHtml(href, innerHtml);
    });
};
