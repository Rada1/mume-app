/** @file Draw the two terrain glow waves into a low-resolution canvas. */
import type { HSLColor } from './environmentGlowUtils';

// --- Wave rendering ---
export function drawEnvironmentGlow(
    ctx: CanvasRenderingContext2D, isMobile: boolean, phase: number, finalAmp: number,
    cur: { cL: HSLColor; c1: HSLColor; c2: HSLColor }, act: number, blur: number
) {
    const { width: w, height: h } = ctx.canvas;
    const brightnessBoost = act * 6;
    const saturationBoost = act * 8;
    const drawWave = (
        offsetPhase: number,
        wavelengthMultiplier: number,
        alpha: number,
        leftYPercent: number,
        rightYPercent: number,
        color: HSLColor
    ) => {
        ctx.save();
        // Bake the feather into each wave before the quarter-size texture is enlarged.
        if ('filter' in ctx) ctx.filter = `blur(${blur}px)`;
        ctx.globalAlpha = alpha;

        const s = Math.min(100, color.s + saturationBoost);
        const l = Math.min(100, color.l + brightnessBoost);

        if (isMobile) {
            // Vertical wave along the right edge: right edge is "bottom" of the wave
            const leftXPercent = leftYPercent;
            const rightXPercent = rightYPercent;

            const grad = ctx.createLinearGradient(
                w * (leftXPercent - 0.15), 0,
                w, 0
            );
            grad.addColorStop(0, `hsla(${color.h}, ${s}%, ${l}%, 0)`);
            grad.addColorStop(0.5, `hsla(${color.h}, ${s}%, ${l}%, ${alpha})`);
            grad.addColorStop(1, `hsla(${color.h}, ${s}%, ${l}%, 1)`);

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(w + 40, -40);
            for (let y = -40; y <= h + 40; y += 6) {
                const ratio = (y + 40) / (h + 80);
                const baseX = w * (leftXPercent + ratio * (rightXPercent - leftXPercent));
                const angle = ratio * Math.PI * 2 * wavelengthMultiplier + phase + offsetPhase;
                const x = baseX + Math.sin(angle) * finalAmp;
                ctx.lineTo(x, y);
            }
            ctx.lineTo(w + 40, h + 40);
            ctx.closePath();
            ctx.fill();
        } else {
            // Horizontal wave at the bottom
            const leftCenterY = h * leftYPercent;
            const grad = ctx.createLinearGradient(
                0, leftCenterY - finalAmp * 2,
                0, h
            );
            grad.addColorStop(0, `hsla(${color.h}, ${s}%, ${l}%, 0)`);
            grad.addColorStop(0.5, `hsla(${color.h}, ${s}%, ${l}%, ${alpha})`);
            grad.addColorStop(1, `hsla(${color.h}, ${s}%, ${l}%, 1)`);

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(-40, h + 40);
            for (let x = -40; x <= w + 40; x += 6) {
                const ratio = (x + 40) / (w + 80);
                const baseY = h * (leftYPercent + ratio * (rightYPercent - leftYPercent));
                const angle = ratio * Math.PI * 2 * wavelengthMultiplier + phase + offsetPhase;
                const y = baseY + Math.sin(angle) * finalAmp;
                ctx.lineTo(x, y);
            }
            ctx.lineTo(w + 40, h + 40);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    };

    const leftY = 0.72;
    const rightY = 0.88;

    // 1. Lighting-colored wave (larger, behind)
    drawWave(0, 0.9, 0.35, leftY - 0.08, rightY - 0.08, cur.cL);

    // 2. Zone-colored wave (smaller, in front)
    drawWave(Math.PI * 0.6, 1.4, 0.6, leftY, rightY, cur.c1);
}
