/**
 * @file EnvironmentGlow.tsx
 * @description Renders a dynamic, fluid environmental backdrop that reacts to terrain, lighting, and keyboard typing.
 */

import React, { useEffect, useRef, useMemo } from 'react';
import { useGame } from '../../context/GameContext';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { normalizeTerrain } from '../../utils/terrainUtils';
import { useInputStore } from '../../stores/useInputStore';
import {
    HSLColor,
    TERRAIN_CONFIGS,
    LIGHTING_COLORS,
    LIGHT_WAVE_HEIGHT_MULTIPLIER,
    adjustForTheme,
    beginGlowColorTransition,
    getZoneGlowPalette,
    getGlowColorTransitionProgress,
    interpolateGlowColors,
    lerp
} from './environmentGlowUtils';
import { drawEnvironmentGlow } from './drawEnvironmentGlow';
import './EnvironmentGlow.css';

interface EnvironmentGlowProps {
    terrain?: string;
    zone?: string | null;
    lighting?: string;
    input?: string;
}

const ZONE_COLOR_TRANSITION_MS = 7000;

export const EnvironmentGlow: React.FC<EnvironmentGlowProps> = ({
    terrain,
    zone,
    lighting = 'none',
}) => {
    const isImmersionMode = useSettingsStore(s => s.isImmersionMode);
    const isPerformanceMode = useSettingsStore(s => s.isPerformanceMode);
    const theme = useSettingsStore(s => s.theme);
    const { viewport } = useGame();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);

    const isMobile = viewport?.isMobile;

    // Track typing activity triggers with target-easing to ensure a smooth, inertia-driven effect
    const prevInputLen = useRef(0);
    const typingActivityTarget = useRef(0);
    const typingActivityCurrent = useRef(0);

    const normTerrain = useMemo(() => normalizeTerrain(terrain || ''), [terrain]);
    const config = useMemo(() => TERRAIN_CONFIGS[normTerrain] || TERRAIN_CONFIGS.default, [normTerrain]);

    const isLightMode = theme === 'light';

    const targetColors = useMemo(() => {
        const lightingRaw = LIGHTING_COLORS[lighting] || LIGHTING_COLORS.none;
        const fallback = normTerrain === 'account-blue' ? config : TERRAIN_CONFIGS.default;
        const palette = getZoneGlowPalette(zone, fallback, isLightMode);
        return {
            ...palette,
            lightingColor: adjustForTheme(lightingRaw, isLightMode),
            speed: config.speed,
            amplitude: config.amplitude,
        };
    }, [config, isLightMode, lighting, normTerrain, zone]);

    const currentColors = useRef({
        c1: { ...targetColors.color1 },
        c2: { ...targetColors.color2 },
        cL: { ...targetColors.lightingColor },
        speed: targetColors.speed,
        amplitude: targetColors.amplitude,
    });

    const colorTransitionRef = useRef(beginGlowColorTransition(currentColors.current, performance.now()));
    const targetColorsRef = useRef(targetColors);
    useEffect(() => {
        colorTransitionRef.current = beginGlowColorTransition(currentColors.current, performance.now());
        targetColorsRef.current = targetColors;
    }, [targetColors]);

    const phaseRef = useRef(0);

    // Subscribe to keyboard typing spikes directly without re-rendering React
    useEffect(() => {
        prevInputLen.current = useInputStore.getState().input.length;
        return useInputStore.subscribe((state) => {
            const len = state.input.length;
            if (len !== prevInputLen.current) {
                typingActivityTarget.current = Math.min(1.0, typingActivityTarget.current + 0.22);
                prevInputLen.current = len;
            }
        });
    }, []);

    // Detect command execution spikes
    useEffect(() => {
        const handleCommandSent = (e: Event) => {
            const customEvent = e as CustomEvent;
            if (customEvent.detail && !customEvent.detail.silent) {
                typingActivityTarget.current = Math.min(1.0, typingActivityTarget.current + 0.65);
            }
        };
        window.addEventListener('mume-command-sent', handleCommandSent);
        return () => window.removeEventListener('mume-command-sent', handleCommandSent);
    }, []);

    // --- Canvas animation loop ---
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !isImmersionMode || isPerformanceMode) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        if ('filter' in ctx) canvas.style.filter = 'none';
        let frameId = 0;
        let lastFrameTime = 0;
        const FRAME_MS = 100; // 10fps for performance efficiency
        const CANVAS_SCALE = 0.25; // Low-frequency blurred wave needs only quarter resolution

        const resize = () => {
            const rect = canvas.parentElement?.getBoundingClientRect();
            const width = Math.floor((rect?.width || canvas.clientWidth) * CANVAS_SCALE);
            const height = Math.floor((rect?.height || canvas.clientHeight) * CANVAS_SCALE);
            if (width !== canvas.width) canvas.width = width;
            if (height !== canvas.height) canvas.height = height;
        };
        resize();

        const observer = new ResizeObserver(resize);
        if (canvas.parentElement) observer.observe(canvas.parentElement);

        const render = (timestamp: number) => {
            if (timestamp - lastFrameTime < FRAME_MS) {
                frameId = requestAnimationFrame(render);
                return;
            }
            lastFrameTime = timestamp;

            if (document.visibilityState === 'hidden' || document.body.classList.contains('ui-scrolling')) {
                frameId = requestAnimationFrame(render);
                return;
            }

            const w = canvas.width;
            const h = canvas.height;
            if (w <= 0 || h <= 0) {
                frameId = requestAnimationFrame(render);
                return;
            }
            ctx.clearRect(0, 0, w, h);

            // Ease zone and lighting colors smoothly across five seconds.
            const colorTransition = colorTransitionRef.current;
            const colorLerp = getGlowColorTransitionProgress(
                timestamp - colorTransition.startedAt,
                ZONE_COLOR_TRANSITION_MS
            );
            const motionLerp = 0.06;
            const cur = currentColors.current;
            const tar = targetColorsRef.current;
            const colors = interpolateGlowColors(colorTransition.from, tar, colorLerp);
            cur.c1 = colors.color1;
            cur.c2 = colors.color2;
            cur.cL = colors.lightingColor;

            cur.speed = lerp(cur.speed, tar.speed, motionLerp);
            cur.amplitude = lerp(cur.amplitude, tar.amplitude, motionLerp);

            typingActivityTarget.current = lerp(typingActivityTarget.current, 0, 0.025);
            typingActivityCurrent.current = lerp(typingActivityCurrent.current, typingActivityTarget.current, 0.045);

            const act = typingActivityCurrent.current;

            const finalSpeed = cur.speed * (1.0 + act * 0.35);
            const cssH = h / CANVAS_SCALE;
            const screenScale = Math.min(3.0, Math.max(0.6, cssH / 350));
            const finalAmp = cur.amplitude * screenScale * LIGHT_WAVE_HEIGHT_MULTIPLIER * (1.0 + act * 0.45);

            phaseRef.current += finalSpeed;
            const phase = phaseRef.current;

            drawEnvironmentGlow(ctx, Boolean(isMobile), phase, finalAmp, cur, act, 16 * CANVAS_SCALE);
            frameId = requestAnimationFrame(render);
        };

        frameId = requestAnimationFrame(render);

        return () => {
            cancelAnimationFrame(frameId);
            observer.disconnect();
        };
    }, [isImmersionMode, isPerformanceMode, isMobile]);

    // Fallback static gradient
    if (!isImmersionMode || isPerformanceMode) {
        const bgStyle = isMobile ? {
            background: `linear-gradient(270deg, 
                hsl(${targetColors.color2.h}, ${targetColors.color2.s}%, ${targetColors.color2.l}%) 0%, 
                hsl(${targetColors.color1.h}, ${targetColors.color1.s}%, ${targetColors.color1.l}%) 20%, 
                transparent 40%)`,
        } : {
            background: `linear-gradient(180deg, 
                transparent 60%, 
                hsl(${targetColors.color1.h}, ${targetColors.color1.s}%, ${targetColors.color1.l}%) 82%, 
                hsl(${targetColors.color2.h}, ${targetColors.color2.s}%, ${targetColors.color2.l}%) 100%)`,
        };
        return (
            <div ref={containerRef} className="environment-glow-container">
                <div className="environment-glow-fallback" style={bgStyle} />
                <div className="environment-glow-overlay" />
            </div>
        );
    }

    return (
        <div ref={containerRef} className="environment-glow-container" aria-hidden="true">
            <canvas ref={canvasRef} className="environment-glow-canvas" />
            <div className="environment-glow-overlay" />
        </div>
    );
};

export default React.memo(EnvironmentGlow);
