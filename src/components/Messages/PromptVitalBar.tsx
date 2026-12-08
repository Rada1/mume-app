/** @file PromptVitalBar.tsx — Segmented bar beneath a prompt vital. */
import React from 'react';

const SEGMENT_COUNT = 6;

// --- Segments ---
export function PromptVitalBar({ percent }: { percent: number }) {
    const filled = Math.max(1, Math.min(SEGMENT_COUNT, Math.round((percent / 100) * SEGMENT_COUNT)));
    return <span className="prompt-seg-bar" aria-hidden="true">
        {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
            <span key={index} className={`prompt-seg${index < filled ? ' is-filled' : ''}`} />
        ))}
    </span>;
}
