/** @file Share one camera snapshot per animation frame across all map inputs. */
import { useCallback, useLayoutEffect, useMemo, type RefObject } from 'react';
import { UpdateCoalescer } from './updateCoalescer';

// --- Read geometry and send the latest state together ---
export function useMapFrameScheduler(canvasRef: RefObject<HTMLCanvasElement | null>, send: () => void) {
  const frames = useMemo(() => new UpdateCoalescer<boolean>(send), [send]);
  const schedule = useCallback(() => frames.push(true), [frames]);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    canvas?.addEventListener('wheel', schedule, { passive: true });
    window.addEventListener('mume-mapper-camera-change', schedule);
    window.addEventListener('mume-mapper-wake', schedule);
    return () => {
      canvas?.removeEventListener('wheel', schedule);
      window.removeEventListener('mume-mapper-camera-change', schedule);
      window.removeEventListener('mume-mapper-wake', schedule);
      frames.dispose();
    };
  }, [canvasRef, frames, schedule]);
  return schedule;
}
