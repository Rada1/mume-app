// @vitest-environment jsdom
/** @file useAtmosphereParser.test.tsx — Sound and state for mount transitions. */
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAtmosphereParser } from './useAtmosphereParser';

// --- Logic Section ---
it('plays dismount and ride sounds for a thrown rider and subsequent remount', () => {
    const ride = vi.fn();
    const dismount = vi.fn();
    const riding = vi.fn();
    const position = vi.fn();
    const { result } = renderHook(() => useAtmosphereParser({
        setWeather: vi.fn(), setIsFoggy: vi.fn(), setLightningEnabled: vi.fn(),
        setPlayerPosition: position, setIsRiding: riding,
        playRideSound: ride, playStopRidingSound: dismount,
    }));
    result.current.parseAtmosphere("zblam! a trained horse doesn't want you riding him anymore.");
    expect(dismount).toHaveBeenCalledTimes(1);
    expect(riding).toHaveBeenLastCalledWith(false);
    expect(position).not.toHaveBeenCalled();
    result.current.parseAtmosphere('you find and remount a trained horse, and begin to ride again.');
    expect(ride).toHaveBeenCalledTimes(1);
    expect(riding).toHaveBeenLastCalledWith(true);
    expect(position).toHaveBeenLastCalledWith('riding');
    result.current.parseAtmosphere("zblam! a warg doesn't want you riding it anymore.", true);
    result.current.parseAtmosphere('you find and remount a warg, and begin to ride again.', true);
    expect(dismount).toHaveBeenCalledTimes(1);
    expect(ride).toHaveBeenCalledTimes(1);
});
