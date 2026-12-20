// @vitest-environment jsdom
/** @file ExpandedRoomDetails.test.tsx — The map room panel presents exits and described entities. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ExpandedRoomDetails } from './ExpandedRoomDetails';

// --- Room presentation ---
const { move, select } = vi.hoisted(() => ({ move: vi.fn(), select: vi.fn() }));
vi.mock('../../hooks/useExpandedRoomDetails', () => ({ useExpandedRoomDetails: () => ({
    name: 'Hall', details: 'City, Bree', description: 'A quiet hall.', color: '#fff',
}) }));
vi.mock('../../hooks/useExpandedRoomContents', () => ({ useExpandedRoomContents: () => ({
    exits: [{ key: 'n', label: 'North', door: null }],
    rows: [{ entry: { id: 'guard', category: 'cat-npc' }, label: 'A guard', description: 'is standing here.' }],
    observedLines: [],
    move, select,
}) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('shows the room description, exits and entity descriptions with working controls', () => {
    render(<ExpandedRoomDetails />);
    expect(screen.getByText('A quiet hall.')).toBeTruthy();
    expect(screen.getByText('is standing here.', { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'North' }));
    expect(move).toHaveBeenCalledWith('n', false, false);
    fireEvent.click(screen.getByRole('button', { name: 'A guard' }));
    expect(select).toHaveBeenCalledOnce();
});
