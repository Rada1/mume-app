/**
 * @file MessageLog.virtualizerStability.test.ts
 * @description Regression guard against CSS sibling selectors on virtualized log rows
 * that cause 60Hz height oscillation at the top overscan boundary.
 */

// --- Test Section ---
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('MessageLog virtualizer layout stability', () => {
    it('does not use DOM sibling combinators on virtualized [data-index] rows in retroMode.css', () => {
        const cssPath = path.resolve(process.cwd(), 'src/styles/retroMode.css');
        const css = fs.readFileSync(cssPath, 'utf8');
        expect(css).not.toMatch(/\[data-index\][^;{]*[+~]\s*\[data-index\]/);
        expect(css).toContain('.message.room-contents-start[data-follows-room-name="true"]');
    });

    it('sets data-follows-room-name and refreshes getItemKey when the capped log shifts in MessageLog.tsx', () => {
        const tsxPath = path.resolve(process.cwd(), 'src/components/Messages/MessageLog.tsx');
        const tsx = fs.readFileSync(tsxPath, 'utf8');
        expect(tsx).toContain('data-follows-room-name={followsRoomName || undefined}');
        expect(tsx).toContain('getItemKey: useCallback((index: number) => displayMessages[index]?.id || index, [displayMessages])');
    });

    it('anchors the live virtual tail and retains fractional browser row heights', () => {
        const source = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Messages/MessageLog.tsx'), 'utf8');
        expect(source).toContain('entry.borderBoxSize?.[0]?.blockSize');
        expect(source).toContain('bottom: anchorLiveTail ? 0 : undefined');
        expect(source).toContain('const anchorLiveTail = !isReadingHistory');
    });

    it('keeps one character portal host outside the conditional prompt and history content', () => {
        const tsxPath = path.resolve(process.cwd(), 'src/components/Messages/MessageLog.tsx');
        const tsx = fs.readFileSync(tsxPath, 'utf8');
        expect(tsx.match(/id="retro-character-footer"/g)).toHaveLength(1);
        expect(tsx).toMatch(/\)\}\s*(?:\{\/\*[^]*?\*\/\}\s*)?<div id="retro-character-footer"\s*\/>\s*<\/div>\s*\);/);
    });
});
