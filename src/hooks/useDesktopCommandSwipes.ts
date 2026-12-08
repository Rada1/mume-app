/**
 * @file useDesktopCommandSwipes.ts
 * @description Press-and-drag directional swipe gestures for desktop command category buttons.
 */

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { CustomButton, SwipeDirection } from '../types';
import { getCommandTreeBasePreview } from '../utils/commandTreePreview';

// --- Direction Geometry ---
const OCTANTS: SwipeDirection[] = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const SWIPE_THRESHOLD_PX = 15;

export const SWIPE_ARROW: Readonly<Record<SwipeDirection, string>> = {
    up: '↑',
    ne: '↗',
    right: '→',
    se: '↘',
    down: '↓',
    sw: '↙',
    left: '←',
    nw: '↖',
};

export interface DesktopActiveSwipe {
    categoryId: string;
    direction: SwipeDirection;
    button: CustomButton;
}

interface DragSession {
    pointerId: number;
    categoryId: string;
    startX: number;
    startY: number;
    swipeCommands: Partial<Record<SwipeDirection, string>>;
    commands: CustomButton[];
    active: DesktopActiveSwipe | null;
}

// --- Gesture Hook ---
export const useDesktopCommandSwipes = ({
    onExecute,
    onPreview,
}: {
    onExecute: (button: CustomButton, event: React.MouseEvent) => void;
    onPreview?: (preview: string | null) => void;
}) => {
    const [activeSwipe, setActiveSwipe] = useState<DesktopActiveSwipe | null>(null);
    const sessionRef = useRef<DragSession | null>(null);
    const suppressClickRef = useRef(false);
    const onPreviewRef = useRef(onPreview);
    onPreviewRef.current = onPreview;

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || !sessionRef.current) return;
            sessionRef.current = null;
            suppressClickRef.current = true;
            setActiveSwipe(null);
            onPreviewRef.current?.(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const consumeSuppressedClick = () => {
        if (!suppressClickRef.current) return false;
        suppressClickRef.current = false;
        return true;
    };

    const getHandlers = (
        categoryId: string,
        swipeCommands: Partial<Record<SwipeDirection, string>> | undefined,
        commands: CustomButton[]
    ) => ({
        onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
            if (event.button !== 0 || !swipeCommands) return;
            suppressClickRef.current = false;
            event.currentTarget.setPointerCapture(event.pointerId);
            sessionRef.current = {
                pointerId: event.pointerId,
                categoryId,
                startX: event.clientX,
                startY: event.clientY,
                swipeCommands,
                commands,
                active: null,
            };
        },
        onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => {
            const session = sessionRef.current;
            if (!session || session.pointerId !== event.pointerId) return;
            const dx = event.clientX - session.startX;
            const dy = event.clientY - session.startY;
            if (Math.hypot(dx, dy) < SWIPE_THRESHOLD_PX) {
                if (session.active) {
                    session.active = null;
                    setActiveSwipe(null);
                    onPreview?.(null);
                }
                return;
            }
            const direction = OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
            if (session.active?.direction === direction) return;
            const cmd = session.swipeCommands[direction];
            const button = cmd ? session.commands.find(entry => entry.command === cmd) : undefined;
            if (!button) {
                if (session.active) {
                    session.active = null;
                    setActiveSwipe(null);
                    onPreview?.(null);
                }
                return;
            }
            session.active = { categoryId: session.categoryId, direction, button };
            setActiveSwipe(session.active);
            onPreview?.(getCommandTreeBasePreview(button.command));
        },
        onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
            const session = sessionRef.current;
            if (!session || session.pointerId !== event.pointerId) return;
            sessionRef.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
            }
            const swiped = session.active;
            setActiveSwipe(null);
            if (swiped) {
                suppressClickRef.current = true;
                onPreviewRef.current?.(null);
                onExecute(swiped.button, event);
            }
        },
        onPointerCancel: (event: React.PointerEvent<HTMLButtonElement>) => {
            const session = sessionRef.current;
            if (!session || session.pointerId !== event.pointerId) return;
            sessionRef.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
            }
            setActiveSwipe(null);
            onPreviewRef.current?.(null);
        },
        onLostPointerCapture: () => {
            if (!sessionRef.current) return;
            sessionRef.current = null;
            setActiveSwipe(null);
            onPreviewRef.current?.(null);
        },
    });

    return { activeSwipe, getHandlers, consumeSuppressedClick };
};
