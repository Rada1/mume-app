// @vitest-environment jsdom
/** @file MobileMapInfoControls.test.tsx - Weather menu and exits dispatch. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MobileMapInfoControls } from './MobileMapInfoControls';

vi.mock('../../context/GameContext', () => ({ useMessageLogRender: () => ({ gameState: 'playing' }) }));

// --- Commands ---
it('opens the weather choices and sends the selected report or exits', () => {
    const execute = vi.fn();
    render(<MobileMapInfoControls execute={execute} />);
    fireEvent.click(screen.getByRole('button', { name: 'Weather' }));
    fireEvent.click(screen.getByRole('button', { name: 'fog' }));
    expect(execute).toHaveBeenCalledWith('weather fog');
    expect(screen.queryByRole('group', { name: 'Weather reports' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Exits' }));
    expect(execute).toHaveBeenCalledWith('exits');
});
