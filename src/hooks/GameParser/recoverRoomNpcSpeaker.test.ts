/** @file recoverRoomNpcSpeaker.test.ts — Covers an NPC speaking after a roster reset. */
import { afterEach, expect, it } from 'vitest';
import type { Message } from '../../types';
import { initialRoomState } from '../../stores/slices/roomSlice';
import { useRoomStore } from '../../stores/useRoomStore';
import { getRoomCharKey, recoveredRoomSpeakerId, rememberOccupant } from '../useGmcpHandlers/roomOccupantParser';
import { recoverRoomNpcSpeaker } from './recoverRoomNpcSpeaker';

const speech: Message = {
    id: 'gandalf-speech', type: 'comm', timestamp: 0, html: '',
    textRaw: "Gandalf says 'Follow me.'", commRoomKey: '#202',
    replyCommand: 'say', commSender: '<character>Gandalf</character>', commAction: 'says',
};

// --- Room-local presence ---
afterEach(() => useRoomStore.setState(initialRoomState));

it('restores just the speaking NPC when Room.Info cleared the old roster', () => {
    const gandalf = { id: 4077, name: 'Gandalf', keyword: 'gandalf', type: 'npc', _roomNum: 201 };
    rememberOccupant(gandalf);
    useRoomStore.setState({ roomNum: 201, chars: { 4077: gandalf, 4099: { id: 4099, name: 'Old Ranger', type: 'npc' } } });
    useRoomStore.getState().applyRoomInfo({ num: 202, name: 'Cosy Inn' });
    expect(useRoomStore.getState().chars).toEqual({});
    recoverRoomNpcSpeaker(speech);
    const key = getRoomCharKey(recoveredRoomSpeakerId(gandalf.id));
    expect(Object.values(useRoomStore.getState().chars)).toHaveLength(1);
    expect(useRoomStore.getState().chars[key]).toMatchObject({ name: 'Gandalf', keyword: 'gandalf', type: 'npc', _roomNum: 202 });
});

it('ignores speech from another room, snoops and directed tells', () => {
    useRoomStore.setState({ roomNum: 202 });
    recoverRoomNpcSpeaker({ ...speech, commRoomKey: '#201' });
    recoverRoomNpcSpeaker({ ...speech, isSnoop: true });
    recoverRoomNpcSpeaker({ ...speech, replyCommand: 'tell' });
    expect(useRoomStore.getState().chars).toEqual({});
});
