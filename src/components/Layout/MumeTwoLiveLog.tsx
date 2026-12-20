/** @file MumeTwoLiveLog.tsx — Room activity, central log and remote chat. */
import { useLayoutEffect, useRef } from 'react';
import { TokenRenderer } from '../Messages/TokenRenderer';
import type { Message } from '../../types';
import { sanitizeMumeHtml } from '../../utils/securityUtils';

// --- Logic Section: Shared message rendering ---
const LiveLines = ({ messages }: { messages: Message[] }) => (
    <ol className="mume-two-live-lines" aria-live="off">
        {messages.map(message => (
            <li key={message.id} data-impact={message.isDamageImpact || message.isAvoidDamageImpact ? 'damage'
                : message.isHitImpact || message.isMissImpact ? 'hit' : undefined}>
                <TokenRenderer tokens={message.tokens} fallbackHtml={sanitizeMumeHtml(message.html)} type={message.type}
                    metadata={{ id: message.id }} />
            </li>
        ))}
    </ol>
);

const useTailScroll = <T extends HTMLElement>(content: unknown, active = true) => {
    const ref = useRef<T>(null);
    const followTail = useRef(true);
    useLayoutEffect(() => {
        const panel = ref.current;
        if (active && panel && followTail.current) panel.scrollTop = panel.scrollHeight;
    }, [content, active]);
    return {
        ref,
        onScroll: (panel: HTMLElement) => {
            followTail.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 48;
        },
    };
};

// --- Logic Section: Room log ---
export const MumeTwoLiveLog = ({ normal }: { normal: Message[] }) => {
    const scroll = useTailScroll<HTMLElement>(normal);
    return <section ref={scroll.ref} className="mume-two-live-log" aria-label="Log"
        onScroll={event => scroll.onScroll(event.currentTarget)}>
        <LiveLines messages={normal} />
    </section>;
};

