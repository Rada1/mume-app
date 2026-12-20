/** @file useTypedScenePanel.ts - Open the matching scene surface once per typed command. */
import { useLayoutEffect, useRef } from 'react';
import type { PopoverState } from '../types';
import type { useMumeTwoScene } from './useMumeTwoScene';
import { useMumeTwoInspectionStore } from '../stores/useMumeTwoInspectionStore';
import { useUIStore } from '../stores/useUIStore';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

// --- Logic Section: Clicks and typed commands share a single scene target ---
export function sceneTargetRequest(roomKey: string, entry: CommandActionTargetEntry): PopoverState {
    return {
        x: 0, y: 0, sceneInlineTarget: roomKey, entityId: entry.id, setId: entry.category,
        category: entry.category, context: entry.context, keyword: entry.keyword, displayName: entry.label,
        hasDoor: entry.hasDoor, isClosed: entry.isClosed, isLocked: entry.isLocked,
    };
}

export function inspectionSubject(target: string): CommandActionTargetEntry {
    return { id: 'scene-subject:' + target, label: target, keyword: target, context: target,
        category: 'cat-room-object', group: 'objects', scope: 'room' };
}

export function resolveSceneTarget(target: string, entries: CommandActionTargetEntry[]) {
    const key = target.trim().toLowerCase();
    const [, ordinal, noun] = /^(?:(\d+)\.)?(.+)$/.exec(key) ?? [];
    if (!noun) return;
    const explicit = entries.find(e => e.keyword.toLowerCase() === key);
    if (explicit) return explicit;
    const numbered = entries.find(e => e.keyword.toLowerCase() === (ordinal || '1') + '.' + noun);
    if (numbered) return numbered;
    const names = entries.map(e => ({ e, name: e.label.toLowerCase().replace(/\s+\(\d+\)$/, '') }));
    const words = names.filter(({ name }) => name === noun || name.split(/[^a-z0-9'-]+/).includes(noun));
    const matches = words.length ? words : names.filter(({ name }) =>
        name.split(/[^a-z0-9'-]+/).some(word => word.startsWith(noun)));
    return matches[Number(ordinal || 1) - 1]?.e;
}

// --- Logic Section: The original command owns capture. Opening never resends it. ---
export function useTypedScenePanel(scene: Pick<ReturnType<typeof useMumeTwoScene>, 'characters' | 'objects' | 'roomKey' | 'closeTarget' | 'selfTarget'>, show: (panel: 'players' | null) => void,
    leaveTranscript: (value: boolean) => void) {
    const typed = useMumeTwoInspectionStore();
    const handled = useRef(typed.id);
    useLayoutEffect(() => {
        useMumeTwoInspectionStore.setState({ mounted: true });
        return () => useMumeTwoInspectionStore.setState({ mounted: false, pending: false });
    }, []);
    useLayoutEffect(() => {
        if (typed.id === handled.current || !typed.view) return;
        handled.current = typed.id;
        leaveTranscript(false);
        const inspect = typed.view === 'examine' || typed.view === 'consider';
        const list = typed.view === 'who' || typed.view === 'where';
        if (list) {
            scene.closeTarget();
            show('players');
            return;
        }
        const entry = inspect ? resolveSceneTarget(typed.target, [...scene.characters, ...scene.objects])
            ?? inspectionSubject(typed.target) : scene.selfTarget;
        show(null);
        const report = typed.view === 'stat' || typed.view === 'score' || typed.view === 'info' ? typed.view : undefined;
        useUIStore.getState().setPopoverState({
            ...sceneTargetRequest(scene.roomKey, entry),
            sceneInspectionCommand: typed.command, sceneTypedId: typed.id,
            isCapturingExamine: typed.view === 'examine' && typed.pending,
            isCapturingConsider: typed.view === 'consider' && typed.pending,
            personalActionKind: report, isCapturingPersonalAction: Boolean(report), hasInspectionCard: Boolean(report),
        });
    }, [typed, scene, show, leaveTranscript]);
}
