/**
 * @file useCaptureParser.ts
 * @description Header-driven parser for the Reactive Capture Machine.
 */

import { useCallback, useRef } from 'react';
import { convertMumeLinkTagsToHtml } from '../../utils/mumeLinkXml';
import { CaptureType, CaptureSession } from '../../types/capture';
import { DrawerLine } from '../../types';
import { Tokenizer } from '../../services/parser/Tokenizer';
import { buildPlayerLineTokens, extractPlayerName } from './playerLineTokens';
import { useArchiveStore } from '../../stores/useArchiveStore';
import { getArchiveListExpectedCount, mergeArchiveEntries, parseArchiveList, parseArchiveRead } from '../../utils/archiveAdapters';
import { useShaperEntityStore } from '../../shaper/model/useShaperEntityStore';
import { useShaperLiveImportStore } from '../../shaper/import/useShaperLiveImportStore';
import { useCommandShopStore } from '../../stores/useCommandShopStore';
import { useCommandPracticeStore } from '../../stores/useCommandPracticeStore';
import { useUIStore } from '../../stores/useUIStore';
import { useCorpseContentsStore } from '../../stores/useCorpseContentsStore';
import { isEmptyObjectListing, reconcileObjectSnapshot } from '../../objects/objectTargetModel';
import { usePanelDataStore } from '../../stores/usePanelDataStore';
import { formatCapturedLookLine } from '../../utils/lookTextUtils';
import { useMumeTwoInspectionStore } from '../../stores/useMumeTwoInspectionStore';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';

// --- Personal Report Capture ---
const publishPersonalReport = (kind: 'info' | 'stat' | 'score', lines: DrawerLine[], entityId?: string) => {
    const store = useUIStore.getState();
    const currentPopover = store.popoverState;
    if (
        !currentPopover?.isCapturingPersonalAction ||
        currentPopover.personalActionKind !== kind ||
        (entityId && currentPopover.entityId !== entityId)
    ) return;
    store.setPopoverState({
        ...currentPopover,
        capturedPersonalActionLines: lines.map(line => line.html || line.text),
        isCapturingPersonalAction: false
    });
};

const getPersonalReportKind = (session: CaptureSession, fallback: 'info' | 'stat' | 'score') => {
    const command = session.metadata?.command?.trim().toLowerCase().split(/\s+/)[0];
    return command === 'info' || command === 'stat' || command === 'score' ? command : fallback;
};

export interface CaptureParserDeps {
    tracksPanelSync?: boolean;
    captureSession: CaptureSession | null;
    setCaptureSession: (val: CaptureSession | null) => void;
    // Drawer setters
    setInventoryLines: (lines: DrawerLine[] | ((previous: DrawerLine[]) => DrawerLine[])) => void;
    setEqLines: (lines: DrawerLine[] | ((previous: DrawerLine[]) => DrawerLine[])) => void;
    setStatsLines: (lines: DrawerLine[]) => void;
    setPracticeLines: (lines: DrawerLine[]) => void;
    setWhoLines: (lines: DrawerLine[]) => void;
    setWhoList: (list: string[]) => void;
    setScoreLines: (lines: DrawerLine[]) => void;
    setInfoLines: (lines: DrawerLine[]) => void;
    setQuestLines: (lines: DrawerLine[]) => void;
    setAchievementLines: (lines: DrawerLine[]) => void;
    setCharacterInfo?: (info: Partial<import('../../types').CharacterInfo>) => void;
    setContainerContents?: React.Dispatch<React.SetStateAction<Record<string, DrawerLine[]>>>;
    practiceHandler?: {
        parsePracticeLine: (text: string) => unknown;
        finalizePractice: () => void;
    };
    registerEntity: (id: string, name: string, location: any, category?: string) => void;
    ansiConvert: any;
    captureStage: React.MutableRefObject<string>;
}

export function useCaptureParser(deps: CaptureParserDeps) {
    const {
        setCaptureSession,
        setInventoryLines, setEqLines, setStatsLines, setPracticeLines,
        setWhoLines, setWhoList, setScoreLines, setInfoLines, setQuestLines, setAchievementLines, registerEntity,
        practiceHandler,
        ansiConvert, captureStage, setContainerContents, setCharacterInfo
    } = deps;
    
    // We use a local ref to ensure synchronous updates while useGameParser 
    // is looping through lines. This avoids stale closures and state timing issues.
    const sessionRef = useRef<CaptureSession | null>(null);
    const pendingFlagsRef = useRef<{ isSilent: boolean; fromDrawer: boolean; command?: string; timestamp?: number }>({ isSilent: false, fromDrawer: false });
    const pendingSilentScoreAtRef = useRef<number | null>(null);
    const pendingSilentCommandsRef = useRef<string[]>([]);
    const lastSilentCaptureEndedAtRef = useRef(0);
    const lastRequestedContainerIdRef = useRef<string | null>(null);

    const setLastRequestedContainerId = useCallback((id: string | null) => {
        lastRequestedContainerIdRef.current = id;
    }, []);

    const checkTriggers = useCallback((line: string, attachedText?: string): CaptureType | null => {
        if (captureStage.current === 'help_action' || sessionRef.current?.type === 'help_action') {
            return 'help_action';
        }
        // Numbered archive rows and quoted message text may resemble other capture headers.
        // Keep the command's response in one session until its real prompt boundary.
        const archiveTypes: CaptureType[] = ['board_list', 'board_read', 'mail_list', 'mail_read', 'book_read'];
        const archiveType = archiveTypes.find(type => type === sessionRef.current?.type || type === captureStage.current);
        if (archiveType) return archiveType;
        // Prompt parsing can split content from a prompt line into attachedText.
        // Keep the current line in the trigger input so unrelated attached text
        // cannot hide a capture header that is present in the line itself.
        const clean = line.trim();
        if (captureStage.current === 'command_report') {
            const commandEcho = pendingFlagsRef.current.command?.trim().toLowerCase();
            const output = clean.replace(/\x1b\[[0-9;]*m/g, '').replace(/^>+\s*/, '').trim().toLowerCase();
            return commandEcho && output === commandEcho ? null : 'command_report';
        }
        const triggerText = [clean, attachedText?.trim()]
            .filter((value): value is string => Boolean(value))
            .join('\n');
        const lower = triggerText.toLowerCase();
        
        let type: CaptureType | null = null;
        if (lower.includes('you are using:') || lower.includes('you are using ...') || lower.includes('you are using\x1b')) type = 'equipment';
        else if (lower.includes('you are equipped with:')) type = 'equipment';
        else if (lower.startsWith('players in the world:') || lower.startsWith('players online') || lower.startsWith('allies online') || lower.startsWith('minions online') || clean === 'Players') type = 'who';
        else if (clean === 'Players' && lower.includes('ob:') && lower.includes('db:')) type = 'equipment'; 
        else if (lower.includes('you are carrying:') || lower.includes('you are carrying ...') || lower.includes('you are carrying\x1b')) type = 'inventory';
        else if (lower.includes('your inventory contains:')) type = 'inventory';
        else if (lower.includes('character name:') || lower.includes('character information for')) type = 'stats';
        else if (clean.startsWith('[stat]')) type = 'stats';
        else if (/^(?:<header>)?\s*skill(?:\s*\/\s*spell)?\s+(?:sessions\s+)?knowledge\b/i.test(clean)) type = 'practice';
        else if (lower.includes('practice sessions left')) type = 'practice';
        else if (/^you have .+ achievements?:?$/i.test(clean)) type = 'achievement';
        else if (lower.includes('unfinished quest') || lower.includes('no unfinished quests') || lower.includes('not found any new quests') || (lower.includes('learnt of') && lower.includes('quest'))) type = 'quests';
        else if (lower.includes(', a level ') || lower.startsWith('you are a ') || lower.includes('real time')) type = 'info';
        else if (/\d+\/\d+ hits, \d+\/\d+ mana, and \d+\/\d+ moves/i.test(lower)) type = 'score';
        else if (clean.match(/^.{0,5}Score for /)) type = 'score';
        else if (lower.startsWith('when you look inside') || lower.startsWith('when you look in ')) type = 'container';
        else if (lower.startsWith('in the corpse of ')) type = 'examine';
        else if (/^message\s+\d+\s+on\s+((?!mailbox|mail).)+:?$/i.test(clean)) type = 'board_read';
        else if (/^bulletin board for .+:$/i.test(clean)) type = 'board_list';
        else if (/^bulletin board:$/i.test(clean)) type = 'board_list';
        else if (lower.includes('board') && lower.includes('messages') && lower.includes('out of')) type = 'board_list';
        else if (/^message\s+\d+:/i.test(clean)) type = 'board_list';
        else if (/^-?\s*\d+(?:#:|\s+:).+\(.+\)$/i.test(clean)) type = 'board_list';
        else if (/^(?:mailbox|mail addressed to you|sent mail|your mail|you have \d+ mails?|mail\s+-\s+\d+\s+messages?)/i.test(clean)) type = 'mail_list';
        else if (/^(?:\+?\s*)?(?:mail|message)?\s*\d+(?:#|:|\.)\s+/i.test(clean) && lower.includes('@')) type = 'mail_list';
        else if (/^(?:mail|message)\s+\d+\s*(?::|\s+(?:in|from|on)\s+(?:your\s+)?(?:mailbox|mail|sent mail))/i.test(clean)) type = 'mail_read';
        else if (lower.includes('mobiles matching ') || lower.includes('matching mobiles')) type = 'shaper_mob_find';
        else if (lower.includes('objects matching ') || lower.includes('matching objects')) type = 'shaper_obj_find';
        else if (clean.match(/^Mobile\s+'[^']+',\s+vnum\s+\d+\./i)) type = 'shaper_mob_stat';
        else if (clean.match(/^Object\s+'[^']+',\s+vnum\s+\d+\./i)) type = 'shaper_obj_stat';
        else if (clean.match(/^Id:[{\[]\d+[}\]],\s+Instances:/i)) {
            const cmd = pendingFlagsRef.current.command ?? '';
            if (cmd.includes('stat o') || cmd.includes('stat object')) {
                type = 'shaper_obj_stat';
            } else {
                type = 'shaper_mob_stat';
            }
        }

        return type;
    }, [captureStage]);

    const startSession = useCallback((type: CaptureType) => {
        // console.log(`[Capture] Starting ${type} session`);
        if (sessionRef.current?.type === type && (Date.now() - sessionRef.current.startTime < 100)) {
            return;
        }

        const archiveView = useArchiveStore.getState().activeView;
        const newSession: CaptureSession = {
            type,
            lines: [],
            startTime: Date.now(),
            isSilent: pendingFlagsRef.current.isSilent,
            fromDrawer: pendingFlagsRef.current.fromDrawer,
            metadata: type === 'help_action'
                ? {
                    command: pendingFlagsRef.current.command,
                    entityId: useUIStore.getState().popoverState?.entityId,
                    helpTopic: useUIStore.getState().popoverState?.helpTopic
                }
                : type === 'practice_action'
                ? { command: pendingFlagsRef.current.command, practiceRequestId: useCommandPracticeStore.getState().requestId }
                : type === 'shop_action'
                ? { command: pendingFlagsRef.current.command, shopRequestId: useCommandShopStore.getState().requestId }
                : type === 'container'
                ? {
                    containerId: lastRequestedContainerIdRef.current,
                    command: pendingFlagsRef.current.command
                }
                : ['stats', 'score', 'info'].includes(type)
                    ? {
                        command: pendingFlagsRef.current.command,
                        entityId: useUIStore.getState().popoverState?.entityId
                    }
                : ['whois', 'examine', 'consider', 'room_action', 'inventory', 'equipment'].includes(type)
                    ? { command: pendingFlagsRef.current.command }
                : ['board_list', 'board_read', 'mail_list', 'mail_read', 'book_read'].includes(type)
                    ? { archiveView }
                    : ['shaper_mob_stat', 'shaper_obj_stat', 'shaper_mob_info', 'shaper_obj_info', 'shaper_mob_find', 'shaper_obj_find',
                        'shaper_live_build_list', 'shaper_live_room_stat', 'shaper_live_com_list', 'shaper_live_lib_list'].includes(type)
                        ? { command: pendingFlagsRef.current.command }
                        : undefined
        };
        const activePopover = useUIStore.getState().popoverState;
        const pendingGearAction = usePinnedGearReportStore.getState().pending;
        if (pendingGearAction && pendingGearAction.command.trim().toLowerCase() === pendingFlagsRef.current.command?.trim().toLowerCase()) {
            newSession.metadata = { ...newSession.metadata, commandReportCommand: pendingGearAction.command };
        }
        const reportCommand = activePopover?.commandReportCommand?.trim();
        if (activePopover?.isCapturingCommandReport && reportCommand?.toLowerCase() === pendingFlagsRef.current.command?.trim().toLowerCase()) {
            newSession.metadata = {
                ...newSession.metadata,
                commandReportCommand: reportCommand,
                commandReportLabel: activePopover.commandReportLabel
            };
        }
        if (type === 'container') {
            lastRequestedContainerIdRef.current = null;
        }
        sessionRef.current = newSession;
        setCaptureSession(newSession);
        console.log(`[Capture] Starting ${type} session. Silent flag from pending:`, newSession.isSilent);

        // Reset pending flags once session starts
        pendingFlagsRef.current = { isSilent: false, fromDrawer: false, command: undefined };

        const stageMap: Record<string, string> = {
            'inventory': 'inv',
            'equipment': 'eq',
            'who': 'who',
            'stats': 'stat',
            'practice': 'practice',
            'help_action': 'help_action',
            'info': 'info',
            'command_report': 'command_report',
            'score': 'score',
            'achievement': 'achievement',
            'board_list': 'board_list',
            'board_read': 'board_read',
            'mail_list': 'mail_list',
            'mail_read': 'mail_read',
            'book_read': 'book_read',
            'shaper_mob_find': 'shaper_mob_find',
            'shaper_obj_find': 'shaper_obj_find',
            'shaper_mob_stat': 'shaper_mob_stat',
            'shaper_obj_stat': 'shaper_obj_stat',
            'shaper_mob_info': 'shaper_mob_info',
            'shaper_obj_info': 'shaper_obj_info',
            'shaper_live_build_list': 'shaper_live_build_list',
            'shaper_live_room_stat': 'shaper_live_room_stat',
            'shaper_live_com_list': 'shaper_live_com_list',
            'shaper_live_lib_list': 'shaper_live_lib_list'
        };
        if (stageMap[type]) {
            captureStage.current = stageMap[type];
        }


    }, [setCaptureSession, captureStage, sessionRef]);

    const decodeXmlEntities = (text: string) => text
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&amp;/gi, '&');

    const stripXmlTags = (text: string) => decodeXmlEntities(text)
        .replace(/<prompt\b[^>]*>.*?<\/prompt>/gi, '')
        .replace(/<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s+[^>]*)?>/g, (tag: string) => /^<[A-Z]>$/.test(tag) ? tag : '');

    const stripXmlTagsPreservingLinks = (text: string) => decodeXmlEntities(text)
        .replace(/<prompt\b[^>]*>.*?<\/prompt>/gi, '')
        .replace(/<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s+[^>]*)?>/g, (tag: string) =>
            /^<[A-Z]>$/.test(tag) || /^<\/?link\b/i.test(tag) ? tag : ''
        );

    const getObjectText = (line: string): string | null => {
        const decoded = decodeXmlEntities(line);
        const match = decoded.match(/<object[^>]*>(.*?)<\/object>/i);
        return match ? stripXmlTags(match[1]).trim() : null;
    };

    const accumulateLine = useCallback((line: string, tokens?: any[], context?: any) => {
        const session = sessionRef.current;
        if (!session) return;

        const cleanLine = line.replace(/\x1b\[[0-9;]*m/g, '');
        const headerLine = stripXmlTags(cleanLine);
        const hasHeaderTag = headerLine !== cleanLine;
        
        let prefix = '';
        let text = hasHeaderTag ? headerLine : cleanLine;
        let rawText = line;
        let isHeader = false;
        let finalTokens = hasHeaderTag ? [] : (tokens || []);

        const lower = text.toLowerCase();
        if (lower.includes('you are using') || lower.includes('you are carrying') || 
            lower.includes('inventory contains') || lower.includes('equipped with') || 
            lower.includes('players online') || lower.includes('players in the world') ||
            lower.includes('player distance') || lower.startsWith('players') ||
            lower.includes('visible players in your area') || lower.startsWith('distance') ||
            lower.startsWith('when you look inside') || lower.startsWith('in the corpse of ') || lower.includes('it is empty.') ||
            lower.startsWith('in your') || cleanLine.toLowerCase().includes('<header>') ||
            lower.includes('matching mobiles') || lower.includes('matching objects') ||
            lower.includes('mobiles matching') || lower.includes('objects matching')) {
            isHeader = true;
        }

        const prefixMatch = ['board_list', 'board_read', 'mail_list', 'mail_read', 'book_read',
            'shaper_live_build_list', 'shaper_live_room_stat', 'shaper_live_com_list', 'shaper_live_lib_list'].includes(session.type)
            ? null
            : cleanLine.match(/^(\s*(?:<|&lt;|\[|\*).*?(?:>|&gt;|\]|\*)\s*)(.*)/i);
        if (prefixMatch && !isHeader) {
            prefix = prefixMatch[1]
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&amp;/g, '&');
            text = prefixMatch[2];
            rawText = line.slice(prefixMatch[1].length);
            
            const tokenizer = Tokenizer.getInstance();
            const locationHint = session.type === 'equipment' ? 'worn' : 'none';
            finalTokens = tokenizer.tokenize(text, context || {}, locationHint);
        }

        // Entity registration for Who names (immediate — small lists)
        if (session.type === 'who' && !isHeader) {
            finalTokens = buildPlayerLineTokens(text, registerEntity) || finalTokens;
        }

        // Entity extraction for Where names (deferred — batched at finalization)
        const objectText = (session.type === 'inventory' || session.type === 'equipment' || session.type === 'container') && !isHeader
            ? getObjectText(line)
            : null;

        // Empty-list responses remain display text rather than targetable objects.
        const emptyListing = isEmptyObjectListing(text);
        if ((session.type === 'inventory' || session.type === 'equipment' || session.type === 'container') && !isHeader && !emptyListing) {
            if (objectText) {
                const itemName = objectText;
                const loc = session.type === 'equipment' ? 'worn' : 'carried';
                registerEntity(`item:${itemName.toLowerCase()}`, itemName, loc, session.type === 'equipment' ? 'cat-worn-object' : 'cat-inventory-object');
            } else {
                // Fallback for plain text items
                const itemName = text.trim();
                if (itemName.length > 3) {
                    const loc = session.type === 'equipment' ? 'worn' : 'carried';
                    registerEntity(`item:${itemName.toLowerCase()}`, itemName, loc, session.type === 'equipment' ? 'cat-worn-object' : 'cat-inventory-object');
                }
            }
        }

        const newLine: DrawerLine = {
            id: Math.random().toString(36).substr(2, 9),
            text: text.trim(),
            rawText,
            html: convertMumeLinkTagsToHtml(ansiConvert.toHtml(stripXmlTagsPreservingLinks(line))),
            prefix,
            tokens: finalTokens,
            isHeader,
            isItem: !isHeader && !emptyListing &&
                (session.type === 'inventory' || session.type === 'equipment' || session.type === 'container' ||
                    (session.type === 'examine' && !/^nothing\.?$/i.test(text.trim()))),
        };

        // Synchronous update of the ref so it's available for the next line
        session.lines.push(newLine);
        console.log(`[Capture] Accumulated line for ${session.type}: "${newLine.text}"`);
    }, [registerEntity, ansiConvert, sessionRef]);

    const finalizeSession = useCallback(() => {
        const session = sessionRef.current;
        if (!session) {
            return;
        }

        const lines = [...session.lines];
        if (['inventory', 'equipment', 'info', 'consider', 'container'].includes(session.type)) {
            useMumeTwoInspectionStore.getState().finish(session.metadata?.command || '', lines.map(formatCapturedLookLine));
        }
        console.log(`[Capture] Finalizing ${session.type} session with ${lines.length} lines`);

        try {
            switch (session.type) {
                case 'inventory':
                    setInventoryLines(previous => reconcileObjectSnapshot(previous, lines));
                    if (deps.tracksPanelSync) usePanelDataStore.getState().complete('inventory');
                    break;
                case 'equipment':
                    setEqLines(previous => reconcileObjectSnapshot(previous, lines));
                    if (deps.tracksPanelSync) usePanelDataStore.getState().complete('equipment');
                    break;
                case 'stats':
                    setStatsLines(lines);
                    publishPersonalReport(getPersonalReportKind(session, 'stat'), lines, session.metadata?.entityId);
                    break;
                case 'who':
                    setWhoLines(lines);
                    setWhoList(
                        lines
                            .filter(l => !l.isHeader)
                            .map(l => extractPlayerName(l.text))
                            .filter((name): name is string => name !== null)
                    );
                    {
                        const store = useUIStore.getState();
                        const currentPopover = store.popoverState;
                        if (currentPopover?.isCapturingWho) {
                            store.setPopoverState({
                                ...currentPopover,
                                capturedWhoLines: lines.map(line => line.html || line.text),
                                isCapturingWho: false
                            });
                        }
                    }
                    break;
                case 'score':
                    setScoreLines(lines);
                    publishPersonalReport(getPersonalReportKind(session, 'score'), lines, session.metadata?.entityId);
                    break;
                case 'info':
                    setInfoLines(lines);
                    publishPersonalReport(getPersonalReportKind(session, 'info'), lines, session.metadata?.entityId);
                    break;
                case 'practice':
                    lines.forEach(line => practiceHandler?.parsePracticeLine(line.text));
                    practiceHandler?.finalizePractice();
                    setPracticeLines(lines);
                    break;
                case 'quests':
                    setQuestLines(lines);
                    break;
                case 'achievement':
                    setAchievementLines(lines);
                    break;
                case 'examine': {
                    useMumeTwoInspectionStore.getState().finish(session.metadata?.command || '', lines.map(formatCapturedLookLine));
                    useCorpseContentsStore.getState().captureContents(session.metadata?.command || '', lines);
                    const store = useUIStore.getState();
                    const currentPopover = store.popoverState;
                    if (currentPopover?.isCapturingExamine && (!currentPopover.sceneInlineTarget ||
                        currentPopover.sceneInspectionCommand === session.metadata?.command)) {
                        store.setPopoverState({
                            ...currentPopover,
                            capturedExamineLines: lines.map(formatCapturedLookLine),
                            isCapturingExamine: false
                        });
                    }
                    break;
                }
                case 'consider': {
                    const store = useUIStore.getState();
                    const currentPopover = store.popoverState;
                    if (currentPopover?.isCapturingConsider && (!currentPopover.sceneInlineTarget ||
                        currentPopover.sceneInspectionCommand === session.metadata?.command)) {
                        store.setPopoverState({
                            ...currentPopover,
                            capturedConsiderLines: lines.map(l => l.html || l.text),
                            isCapturingConsider: false
                        });
                    }
                    break;
                }
                case 'help_action': {
                    const store = useUIStore.getState();
                    const currentPopover = store.popoverState;
                    const sameRequest = currentPopover?.entityId === session.metadata?.entityId &&
                        currentPopover.helpTopic?.toLowerCase() === String(session.metadata?.helpTopic || '').toLowerCase();
                    if (currentPopover?.isCapturingHelp && sameRequest) {
                        store.setPopoverState({
                            ...currentPopover,
                            capturedHelpLines: lines.map(line => line.html || line.text),
                            isCapturingHelp: false
                        });
                    }
                    break;
                }
                case 'whois': {
                    const store = useUIStore.getState();
                    const currentPopover = store.popoverState;
                    // Background commands can replace pending command metadata before
                    // the first Whois line arrives. The active Whois capture is the
                    // reliable response boundary here.
                    if (currentPopover?.isCapturingWhois && (!currentPopover.sceneInlineTarget ||
                        currentPopover.sceneInspectionCommand === session.metadata?.command)) {
                        store.setPopoverState({
                            ...currentPopover,
                            capturedWhoisLines: lines.map(l => l.html || l.text),
                            isCapturingWhois: false
                        });
                    }
                    break;
                }
                case 'shop_action': {
                    useCommandShopStore.getState().receiveOutput(session.metadata?.shopRequestId, lines);
                    break;
                }
                case 'practice_action': {
                    const practice = useCommandPracticeStore.getState();
                    if (practice.requestId === session.metadata?.practiceRequestId && practice.pendingCommand) {
                        lines.forEach(line => practiceHandler?.parsePracticeLine(line.text));
                        practice.complete(session.metadata?.practiceRequestId, lines);
                    }
                    break;
                }
                case 'room_action': {
                    const store = useUIStore.getState();
                    const currentPopover = store.popoverState;
                    const command = session.metadata?.command?.trim().toLowerCase();
                    if (currentPopover?.isCapturingRoomAction && currentPopover.roomActionKind === command) {
                        store.setPopoverState({
                            ...currentPopover,
                            capturedRoomActionLines: lines.map(line => line.html || line.text),
                            isCapturingRoomAction: false
                        });
                    }
                    break;
                }
                case 'self_title': {
                    const text = lines.map(l => l.text).join(' ');
                    const match = text.match(/current title is\s+(.+?)\.?\s*$/i) || text.match(/title is now\s+(.+?)\.?\s*$/i);
                    // If MUME refused the request (e.g. another edit session was
                    // still open), don't clobber the title with the error text.
                    if (!match) break;
                    const title = match[1].trim();
                    setCharacterInfo?.({ title: /^none$/i.test(title) ? '' : title });
                    break;
                }
                case 'command_report':
                    break;
                case 'container': {
                    const containerId = session.metadata?.containerId;
                    if (containerId && setContainerContents) {
                        setContainerContents(prev => ({
                            ...prev,
                            [containerId]: reconcileObjectSnapshot(prev[containerId] || [], lines)
                        }));
                    }
                    const command = session.metadata?.command || '';
                    if (!session.isSilent && /^look\s+(?:in|inside)\s+/i.test(command)) {
                        const store = useUIStore.getState();
                        const currentPopover = store.popoverState;
                        if (currentPopover?.isCapturingExamine && currentPopover.examineMode === 'look') {
                            store.setPopoverState({
                                ...currentPopover,
                                capturedExamineLines: lines.map(formatCapturedLookLine),
                                isCapturingExamine: false
                            });
                        }
                    }
                    break;
                }
                case 'board_list':
                case 'mail_list': {
                    const store = useArchiveStore.getState();
                    const view = session.metadata?.archiveView || store.activeView;
                    const parsedEntries = parseArchiveList(lines, view);
                    const expectedCount = getArchiveListExpectedCount(lines, view);
                    const isCompleteList = expectedCount !== null && parsedEntries.length >= expectedCount;
                    const nextEntries = isCompleteList
                        ? parsedEntries
                        : mergeArchiveEntries(store.entriesByView[view], parsedEntries);
                    store.setEntries(view, nextEntries);
                    store.setIsLoadingList(false);
                    break;
                }
                case 'board_read':
                case 'mail_read': {
                    const store = useArchiveStore.getState();
                    const view = session.metadata?.archiveView || store.activeView;
                    store.setActiveDetail(parseArchiveRead(lines, view, store.activeDetail));
                    store.setIsLoadingDetail(false);
                    break;
                }
                case 'shaper_mob_find': {
                    const parsed = lines
                        .filter(l => !l.isHeader && l.text.trim().length > 0)
                        .map(l => {
                            const text = l.text.trim();
                            // Match MUME format: 70: orc : an Ohurk-uai soldier
                            const match = text.match(/^\s*(\d+)\s*:\s*(?:([^:]+)\s*:\s*)?(.*)$/);
                            if (match) {
                                const vnum = parseInt(match[1], 10);
                                const name = (match[3] || match[2] || '').trim();
                                if (name && !name.toLowerCase().includes('no match') && !name.toLowerCase().includes('matching')) {
                                    return { vnum, name };
                                }
                            } else {
                                const fallbackMatch = text.match(/^\s*(?:\[?\s*(\d+)\s*\]?\.?\s+)?(.*)$/);
                                if (fallbackMatch) {
                                    const vnum = parseInt(fallbackMatch[1], 10);
                                    const name = fallbackMatch[2].trim();
                                    if (!isNaN(vnum) && name && !name.toLowerCase().includes('no match') && !name.toLowerCase().includes('matching')) {
                                        return { vnum, name };
                                    }
                                }
                            }
                            return null;
                        })
                        .filter((x): x is { vnum: number; name: string } => x !== null);
                    useShaperEntityStore.getState().setMobilesResult(parsed);
                    break;
                }
                case 'shaper_obj_find': {
                    const parsed = lines
                        .filter(l => !l.isHeader && l.text.trim().length > 0)
                        .map(l => {
                            const text = l.text.trim();
                            // Match MUME format: 70: orc : an Ohurk-uai soldier
                            const match = text.match(/^\s*(\d+)\s*:\s*(?:([^:]+)\s*:\s*)?(.*)$/);
                            if (match) {
                                const vnum = parseInt(match[1], 10);
                                const name = (match[3] || match[2] || '').trim();
                                if (name && !name.toLowerCase().includes('no match') && !name.toLowerCase().includes('matching')) {
                                    return { vnum, name };
                                }
                            } else {
                                const fallbackMatch = text.match(/^\s*(?:\[?\s*(\d+)\s*\]?\.?\s+)?(.*)$/);
                                if (fallbackMatch) {
                                    const vnum = parseInt(fallbackMatch[1], 10);
                                    const name = fallbackMatch[2].trim();
                                    if (!isNaN(vnum) && name && !name.toLowerCase().includes('no match') && !name.toLowerCase().includes('matching')) {
                                        return { vnum, name };
                                    }
                                }
                            }
                            return null;
                        })
                        .filter((x): x is { vnum: number; name: string } => x !== null);
                    useShaperEntityStore.getState().setObjectsResult(parsed);
                    break;
                }
                case 'shaper_mob_stat': {
                    const text = lines.map(l => l.text).join('\n');
                    const rawText = lines.map(l => l.rawText || l.text).join('\n');
                    let vnum = NaN;
                    let name = '';

                    for (const l of lines) {
                        const idMatch = l.text.match(/^Id:[{\[](\d+)[}\]]/i)
                            || l.text.match(/\bV-number:\s*\[?(\d+)\]?/i)
                            || l.text.match(/vnum\s+(\d+)\b/i);
                        if (idMatch) {
                            vnum = parseInt(idMatch[1], 10);
                        }

                        const nameMatch = l.text.match(/Short desc(?:ription)?:\s*(?:\[([^\]]*)\]|(.+))/i)
                            || l.text.match(/^Mobile\s+'([^']*)'/i);
                        if (nameMatch) {
                            name = (nameMatch[1] || nameMatch[2]).trim();
                        }
                    }

                    if (!isNaN(vnum)) {
                        let level = 0;
                        let mobClass = 'UNKNOWN';
                        let align = 0;

                        for (const l of lines) {
                            const lvlMatch = l.text.match(/Level:\s*(?:\[(\d+)\]|(\d+))/i);
                            if (lvlMatch) level = parseInt(lvlMatch[1] || lvlMatch[2], 10);

                            const classMatch = l.text.match(/Class:\s*(?:\[([^\]]+)\]|([^,\n]+))/i);
                            if (classMatch) mobClass = (classMatch[1] || classMatch[2]).trim();

                            const alignMatch = l.text.match(/(?:Align|Alignment):\s*(?:\[(-?\d+)\]|(-?\d+))/i);
                            if (alignMatch) align = parseInt(alignMatch[1] || alignMatch[2], 10);
                        }

                        useShaperEntityStore.getState().setMobileStatResult({
                            vnum,
                            name: name || 'UNKNOWN',
                            level,
                            class: mobClass,
                            align,
                            rawText
                        });
                    } else {
                        const cmdText = session.metadata?.command || '';
                        const cmdMatch = cmdText.match(/\/stat\s+[a-z]\s+(\d+)/i);
                        if (cmdMatch) {
                            const vnum = parseInt(cmdMatch[1], 10);
                            useShaperEntityStore.getState().setMobileStatResult({
                                vnum,
                                name: 'ERROR: Template not found',
                                level: 0,
                                class: 'UNKNOWN',
                                align: 0,
                                rawText: rawText || 'Template not found on MUD.'
                            });
                        }
                    }
                    break;
                }
                case 'shaper_obj_stat': {
                    const text = lines.map(l => l.text).join('\n');
                    const rawText = lines.map(l => l.rawText || l.text).join('\n');
                    let vnum = NaN;
                    let name = '';

                    for (const l of lines) {
                        const idMatch = l.text.match(/^Id:[{\[](\d+)[}\]]/i)
                            || l.text.match(/\bV-number:\s*\[?(\d+)\]?/i)
                            || l.text.match(/vnum\s+(\d+)\b/i);
                        if (idMatch) {
                            vnum = parseInt(idMatch[1], 10);
                        }

                        const nameMatch = l.text.match(/Short desc(?:ription)?:\s*(?:\[([^\]]*)\]|(.+))/i)
                            || l.text.match(/^Object\s+'([^']*)'/i);
                        if (nameMatch) {
                            name = (nameMatch[1] || nameMatch[2]).trim();
                        }
                    }

                    if (!isNaN(vnum)) {
                        let objType = 'UNKNOWN';
                        let weight = 0;
                        let value = 0;
                        let extraFlags: string[] = [];
                        let wearFlags: string[] = [];

                        for (const l of lines) {
                            // MUME prints the object type as "Item type: FOOD"; keep
                            // the looser "Type:" form as a fallback for other outputs.
                            const typeMatch = l.text.match(/\bItem type:\s*(?:\[([^\]]+)\]|([^,\n]+))/i)
                                || l.text.match(/\bType:\s*(?:\[([^\]]+)\]|([^,\n]+))/i);
                            if (typeMatch) objType = (typeMatch[1] || typeMatch[2]).trim();

                            const extraMatch = l.text.match(/Extra flags:\s*(?:\[([^\]]+)\]|([^,\n]+))/i);
                            if (extraMatch) {
                                const flagsText = (extraMatch[1] || extraMatch[2]).trim();
                                if (flagsText.toLowerCase() !== 'none') {
                                    extraFlags = flagsText.split(/[\s,]+/).map(f => f.trim()).filter(Boolean);
                                }
                            }

                            // MUME prints wear locations as "Can be worn on: take legs"
                            // — this is the definitive source for the TAKE flag and
                            // wear slots. Fall back to the older "Wear flags:" label.
                            const wornMatch = l.text.match(/Can be worn on:\s*([^\n]+)/i);
                            if (wornMatch) {
                                const wornText = wornMatch[1].trim();
                                if (wornText && !/^(none|nothing)$/i.test(wornText)) {
                                    wearFlags = wornText.split(/[\s,]+/).map(f => f.trim()).filter(Boolean);
                                }
                            }

                            const wearMatch = l.text.match(/Wear flags:\s*(?:\[([^\]]+)\]|([^.\n]+))/i);
                            if (wearMatch && wearFlags.length === 0) {
                                const flagsText = (wearMatch[1] || wearMatch[2]).trim();
                                if (flagsText.toLowerCase() !== 'none') {
                                    wearFlags = flagsText.split(/[\s,]+/).map(f => f.trim()).filter(Boolean);
                                }
                            }

                            const weightMatch = l.text.match(/Weight:\s*(?:\[([\d.]+)(?:\s*kg)?\]|([\d.]+))/i);
                            if (weightMatch) weight = parseFloat(weightMatch[1] || weightMatch[2]);

                            const valueMatch = l.text.match(/Value:\s*(?:\[(\d+)\]|(\d+))/i);
                            if (valueMatch) value = parseInt(valueMatch[1] || valueMatch[2], 10);
                        }

                        useShaperEntityStore.getState().setObjectStatResult({
                            vnum,
                            name: name || 'UNKNOWN',
                            type: objType,
                            weight,
                            value,
                            extraFlags,
                            wearFlags,
                            rawText
                        });
                    } else {
                        const cmdText = session.metadata?.command || '';
                        const cmdMatch = cmdText.match(/\/stat\s+[a-z]\s+(\d+)/i);
                        if (cmdMatch) {
                            const vnum = parseInt(cmdMatch[1], 10);
                            useShaperEntityStore.getState().setObjectStatResult({
                                vnum,
                                name: 'ERROR: Template not found',
                                type: 'UNKNOWN',
                                weight: 0,
                                value: 0,
                                extraFlags: [],
                                wearFlags: [],
                                rawText: rawText || 'Template not found on MUD.'
                            });
                        }
                    }
                    break;
                }
                case 'shaper_mob_info': {
                    const text = lines.map(l => l.rawText || l.text).join('\n');
                    const cmdText = session.metadata?.command || '';
                    const cmdMatch = cmdText.match(/\/info\s+[a-z]\s+(\d+)/i);
                    if (cmdMatch) {
                        const vnum = parseInt(cmdMatch[1], 10);
                        useShaperEntityStore.getState().setMobileInfoResult(vnum, text);
                    }
                    break;
                }
                case 'shaper_obj_info': {
                    const text = lines.map(l => l.rawText || l.text).join('\n');
                    const cmdText = session.metadata?.command || '';
                    const cmdMatch = cmdText.match(/\/info\s+[a-z]\s+(\d+)/i);
                    if (cmdMatch) {
                        const vnum = parseInt(cmdMatch[1], 10);
                        useShaperEntityStore.getState().setObjectInfoResult(vnum, text);
                    }
                    break;
                }
                case 'shaper_live_build_list':
                case 'shaper_live_room_stat':
                case 'shaper_live_com_list':
                case 'shaper_live_lib_list': {
                    useShaperLiveImportStore.getState().receiveCapture({
                        type: session.type,
                        command: session.metadata?.command ?? '',
                        output: lines.map(l => l.text).join('\n')
                    });
                    break;
                }
            }
        } catch (err) {
            console.error(`[Capture] Error updating ${session.type} lines:`, err);
        }

        if (session.metadata?.commandReportCommand) {
            usePinnedGearReportStore.getState().finishAction(String(session.metadata.commandReportCommand), lines.map(line => line.html || line.text));
            const store = useUIStore.getState();
            const currentPopover = store.popoverState;
            if (currentPopover?.isCapturingCommandReport &&
                currentPopover.commandReportCommand?.trim().toLowerCase() === String(session.metadata.commandReportCommand).toLowerCase()) {
                store.setPopoverState({
                    ...currentPopover,
                    capturedCommandReportLines: lines.map(line => line.html || line.text),
                    isCapturingCommandReport: false
                });
            }
        }

        const endedSilentCapture = !!session.isSilent;
        if (endedSilentCapture) {
            lastSilentCaptureEndedAtRef.current = Date.now();
        }

        sessionRef.current = null;
        setCaptureSession(null);

        const currentStage = captureStage.current;
        const normalizedExpected = currentStage === 'eq' ? 'equipment'
            : currentStage === 'inv' ? 'inventory'
            : (currentStage === 'stat' || currentStage === 'status') ? 'stats'
            : currentStage === 'quest' ? 'quests'
            : currentStage === 'sc' ? 'score'
            : currentStage;

        captureStage.current = 'none';
        pendingFlagsRef.current = { isSilent: false, fromDrawer: false, command: undefined, timestamp: undefined };
    }, [setInventoryLines, setEqLines, setStatsLines, setWhoLines, setWhoList, setScoreLines, setInfoLines, setPracticeLines, setQuestLines, setAchievementLines, setCaptureSession, captureStage, pendingFlagsRef, practiceHandler, setContainerContents, setCharacterInfo, deps.tracksPanelSync]);

    const hasSession = useCallback(() => sessionRef.current !== null, [sessionRef]);
    const isSilent = useCallback(() => sessionRef.current?.isSilent || false, [sessionRef]);
    const isFromDrawer = useCallback(() => sessionRef.current?.fromDrawer || false, [sessionRef]);
    const getActiveType = useCallback(() => sessionRef.current?.type || 'none', [sessionRef]);
    const isPendingSilent = useCallback(() => {
        if (!pendingFlagsRef.current.isSilent) return false;
        if (pendingFlagsRef.current.timestamp && Date.now() - pendingFlagsRef.current.timestamp > 2500) {
            pendingFlagsRef.current.isSilent = false;
            return false;
        }
        return true;
    }, []);
    
    const normalizeCommandEcho = useCallback((value: string) => value
        .replace(/\x1b\[[0-9;]*m/g, '')
        .replace(/<\/?prompt[^>]*>/gi, '')
        .replace(/&gt;/gi, '>')
        .replace(/&lt;/gi, '<')
        .replace(/&amp;/gi, '&')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' '), []);

    const setPendingFlags = useCallback((isSilent: boolean, fromDrawer: boolean, command?: string) => {
        pendingFlagsRef.current = { isSilent, fromDrawer, command, timestamp: Date.now() };
        if (/^(?:score|sc)(?:\s|$)/i.test(command?.trim() ?? '')) {
            pendingSilentScoreAtRef.current = isSilent ? Date.now() : null;
        }
        if (!isSilent || !command?.trim()) return;

        pendingSilentCommandsRef.current.push(normalizeCommandEcho(command));
        if (pendingSilentCommandsRef.current.length > 20) {
            pendingSilentCommandsRef.current.shift();
        }
    }, [normalizeCommandEcho]);

    const clearPendingFlags = useCallback(() => {
        pendingFlagsRef.current = { isSilent: false, fromDrawer: false, command: undefined, timestamp: undefined };
    }, []);

    const resetSession = useCallback(() => {
        sessionRef.current = null;
        setCaptureSession(null);
        captureStage.current = 'none';
        pendingFlagsRef.current = { isSilent: false, fromDrawer: false, command: undefined, timestamp: undefined };
        pendingSilentScoreAtRef.current = null;
        pendingSilentCommandsRef.current = [];
    }, [setCaptureSession, captureStage]);

    const shouldSuppressCommandEcho = useCallback((line: string, attachedText?: string) => {
        const pending = pendingSilentCommandsRef.current;
        if (pending.length === 0) return false;

        const candidates = [attachedText, line]
            .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
            .map(normalizeCommandEcho);

        const matchIndex = pending.findIndex(command => candidates.includes(command));
        if (matchIndex === -1) return false;

        pending.splice(matchIndex, 1);
        return true;
    }, [normalizeCommandEcho]);

    const shouldSuppressSilentBlank = useCallback((line: string) => {
        if (line.trim().length > 0) return false;
        if (sessionRef.current?.isSilent || pendingFlagsRef.current.isSilent) return true;
        return Date.now() - lastSilentCaptureEndedAtRef.current < 900;
    }, []);

    const shouldSuppressSilentScoreResponse = useCallback(() => {
        const pendingAt = pendingSilentScoreAtRef.current;
        if (sessionRef.current?.type === 'score' && sessionRef.current.isSilent) {
            pendingSilentScoreAtRef.current = null;
            return true;
        }
        if (pendingAt === null) return false;
        pendingSilentScoreAtRef.current = null;
        return Date.now() - pendingAt <= 10_000;
    }, [sessionRef]);

    const getSession = useCallback(() => sessionRef.current, [sessionRef]);
    const getPendingCommand = useCallback(() => pendingFlagsRef.current.command, []);

    return {
        checkTriggers,
        startSession,
        accumulateLine,
        finalizeSession,
        hasSession,
        isSilent,
        isFromDrawer,
        getActiveType,
        setPendingFlags,
        clearPendingFlags,
        resetSession,
        isPendingSilent,
        shouldSuppressCommandEcho,
        shouldSuppressSilentBlank,
        shouldSuppressSilentScoreResponse,
        setLastRequestedContainerId,
        getSession,
        getPendingCommand
    };
}
