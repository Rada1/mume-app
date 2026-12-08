/** @file MumeTwoSceneText.tsx — Brief opacity transitions for changing room text. */
import { useEffect, useState } from 'react';
import './MumeTwoSceneText.css';

// --- Text transition ---
export const MumeTwoSceneText = ({ as: Element = 'p', className, text = '', announce = false }: {
    as?: 'p' | 'h1';
    className?: string;
    text?: string;
    announce?: boolean;
}) => {
    const [transition, setTransition] = useState({ text, outgoing: '' });
    if (text !== transition.text) setTransition({ text, outgoing: transition.text });

    useEffect(() => {
        if (!transition.outgoing) return;
        const timer = window.setTimeout(() => {
            setTransition(current => current === transition ? { ...current, outgoing: '' } : current);
        }, 120);
        return () => window.clearTimeout(timer);
    }, [transition]);

    return <Element className={`mume-two-changing-text ${className ?? ''}`} aria-live={announce ? 'polite' : undefined}>
        {transition.outgoing && <span className="mume-two-text-outgoing" aria-hidden="true">{transition.outgoing}</span>}
        <span key={text} className="mume-two-text-incoming">{text}</span>
    </Element>;
};
