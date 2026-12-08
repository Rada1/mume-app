/** @file AsciiFrame.tsx — Decorative ASCII terminal border with optional inline title. */
import React from 'react';
import './AsciiFrame.css';

const asciiDashes = '-'.repeat(512);
const asciiPipes = '|\n'.repeat(512);

// --- Prompt display ---
export function AsciiRule() {
    return <span className="ascii-rule" aria-hidden="true">{asciiDashes}</span>;
}

export function AsciiFrame({ title }: { title?: string }) {
    return <span className="compact-prompt-frame" aria-hidden="true">
        <span className="compact-prompt-frame-edge">
            <span className="ascii-frame-corner">+</span>{title ? `-- ${title} ` : ''}<AsciiRule /><span className="ascii-frame-corner">+</span>
        </span>
        <span className="compact-prompt-frame-side">{asciiPipes}</span>
        <span className="compact-prompt-frame-side">{asciiPipes}</span>
        <span className="compact-prompt-frame-edge"><span className="ascii-frame-corner">+</span><AsciiRule /><span className="ascii-frame-corner">+</span></span>
    </span>;
}
