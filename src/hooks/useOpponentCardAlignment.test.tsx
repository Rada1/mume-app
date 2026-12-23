// @vitest-environment jsdom
/** @file useOpponentCardAlignment.test.tsx — Buffer visibility in the party list. */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useOpponentCardAlignment } from './useOpponentCardAlignment';

// --- Logic Section ---
afterEach(cleanup);
function Fixture({ buffer }: { buffer: string | null }) {
    const refs = useOpponentCardAlignment(buffer, 2);
    return <div ref={node => {
        refs.rosterSectionRef.current = node;
        if (node) node.getBoundingClientRect = () => ({ top: 0, bottom: 100 } as DOMRect);
    }}><div ref={node => {
        refs.bufferRowRef.current = node;
        if (node) node.getBoundingClientRect = () => ({ top: 140, bottom: 180 } as DOMRect);
    }}>Buffer</div></div>;
}
it('reveals a newly selected buffer without resetting manual scroll on rerender', () => {
    const view = render(<Fixture buffer={null} />);
    const section = view.container.firstElementChild as HTMLElement;
    view.rerender(<Fixture buffer="first" />);
    expect(section.scrollTop).toBe(80);
    section.scrollTop = 10;
    view.rerender(<Fixture buffer="first" />);
    expect(section.scrollTop).toBe(10);
    view.rerender(<Fixture buffer="second" />);
    expect(section.scrollTop).toBe(90);
});
