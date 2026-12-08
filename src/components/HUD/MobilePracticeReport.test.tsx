// @vitest-environment jsdom
/** @file MobilePracticeReport.test.tsx - Captured practice rows and actions. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MobilePracticeReport } from './MobilePracticeReport';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
vi.mock('../../hooks/executeCommandPanelInput', () => ({ executeCommandPanelInput: vi.fn() }));

// --- Captured report ---
afterEach(cleanup);
it('shows the server list and offers practice and help for a skill', () => {
    const game = { practice:{practiceData:{skills:[{name:'bash'}]}}, triggerHaptic:vi.fn() };
    const controller = {game, ui:{practiceLines:[{id:'header',text:'Skill   Knowledge'}, {id:'bash',text:'bash    superb'}]}, practice:{browse:vi.fn()}};
    render(<MobilePracticeReport controller={controller as never} onClose={vi.fn()} />);
    expect(screen.getByText(/Skill\s+Knowledge/)).toBeTruthy();
    fireEvent.click(screen.getByText(/bash\s+superb/));
    fireEvent.click(screen.getByRole('button', {name:'Practice'}));
    expect(executeCommandPanelInput).toHaveBeenCalledWith(game, 'practice bash');
    fireEvent.click(screen.getByText(/bash\s+superb/));
    fireEvent.click(screen.getByRole('button', {name:'Help'}));
    expect(executeCommandPanelInput).toHaveBeenCalledWith(game, 'help bash');
});
