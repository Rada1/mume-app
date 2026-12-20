// @vitest-environment jsdom
/** @file useTypedScenePanel.test.ts - Typed commands open a panel without dispatching another command. */
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { resolveSceneTarget, useTypedScenePanel } from './useTypedScenePanel';
import { useMumeTwoInspectionStore } from '../stores/useMumeTwoInspectionStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUIStore } from '../stores/useUIStore';
import { CaptureMiddleware } from '../services/command/middlewares/CaptureMiddleware';
import type { CommandContext } from '../services/command/types';

// --- Logic Section: Typed input and panel selection ---
afterEach(() => {
    useSettingsStore.setState({ isMumeTwoMode: false });
    useUIStore.getState().setPopoverState(null);
});
const orc = { id:'orc1', keyword:'orc', label:'A large orc', category:'cat-npc' };
const setup = () => {
    useSettingsStore.setState({ isMumeTwoMode: true });
    const show = vi.fn();
    const scene = { characters:[orc], objects:[], roomKey:'#1', closeTarget: vi.fn(),
        selfTarget:{id:'self', label:'You', category:'cat-ally'} } as unknown as Parameters<typeof useTypedScenePanel>[0];
    const context = { setPendingFlags:vi.fn(), captureStage:{current:'none'}, finalizeCapture:vi.fn(),
        executeCommand:vi.fn() } as unknown as CommandContext;
    const hook = renderHook(() => useTypedScenePanel(scene, show, vi.fn()));
    const send = (cmd:string, silent=false) => act(() => {
        CaptureMiddleware(cmd, context, {silent, isSystem:false, fromDrawer:false});
    });
    return { send, context, show, hook };
};
it('switches equipment and inventory repeatedly on You and then anchors examine to the orc', () => {
    const {send,show,context,hook} = setup();
    for (const cmd of ['eq','inv','eq','info','score','stat','exa orc','examine orc','consider orc','look at orc']) {
        send(cmd);
        if (cmd === 'exa orc') {
            expect(show).toHaveBeenLastCalledWith(null);
            expect(useUIStore.getState().popoverState?.isCapturingExamine).toBe(true);
        }
        expect(context.setPendingFlags).toHaveBeenLastCalledWith(true,true,cmd);
        expect(useUIStore.getState().popoverState).toMatchObject({sceneInspectionCommand:cmd,
            entityId:cmd.includes('orc') ? 'orc1':'self',sceneTypedId:useMumeTwoInspectionStore.getState().id});
    }
    expect(context.executeCommand).not.toHaveBeenCalled();
    hook.unmount();
    send('inv');
    expect(context.setPendingFlags).toHaveBeenLastCalledWith(false,false,'inv');
});
it('uses the same scene popover for unlisted targets and leaves background refreshes alone', () => {
    const {send,show,hook,context} = setup();
    send('examine fountain');
    expect(show).toHaveBeenLastCalledWith(null);
    expect(useUIStore.getState().popoverState).toMatchObject({ sceneInlineTarget: '#1', entityId: 'scene-subject:fountain' });
    const id = useMumeTwoInspectionStore.getState().id;
    send('inv', true);
    send('look');
    useSettingsStore.setState({ isMumeTwoMode:false });
    send('eq');
    expect(context.setPendingFlags).toHaveBeenLastCalledWith(false,false,'eq');
    expect(useMumeTwoInspectionStore.getState().id).toBe(id);
    hook.unmount();
});

it('uses the first numbered enemy for an unqualified noun and honors explicit ordinals', () => {
    const entries = [1, 2].map(n => ({ ...orc, id: String(n), keyword: n + '.orc', context: 'orc',
        group: 'npcs' as const, scope: 'room' as const }));
    expect(resolveSceneTarget('orc', entries)).toBe(entries[0]);
    expect(resolveSceneTarget('2.orc', entries)).toBe(entries[1]);
    expect(resolveSceneTarget('3.orc', entries)).toBeUndefined();
});
