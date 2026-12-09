// @vitest-environment jsdom
/** @file MobilePracticeReport.test.tsx - Mobile uses the shared desktop practice browser. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { MobilePracticeReport } from './MobilePracticeReport';

afterEach(cleanup);
it('shows the shared skill ledger and lets the user select a skill', () => {
    useSettingsStore.setState({isRetroMode:true, theme:'dark', isClassicMode:false});
    const skill = {name:'Bash', knowledge:'Good', sessions:'2/29'};
    const practice = {browse:vi.fn(), selectSkill:vi.fn(), groups:[{label:'Warrior', skills:[skill]}],
        skills:[skill], selected:null, guild:{hasGuildmaster:true, available:true, sessionsLeft:7}, report:{}, outputVisible:false};
    const controller = {game:{}, practice, previewEntity:vi.fn(), executeHelp:vi.fn()};
    render(<MobilePracticeReport controller={controller as never} onClose={vi.fn()} />);
    expect(practice.browse).toHaveBeenCalledOnce();
    expect(screen.getByText('7 sessions left')).toBeTruthy();
    expect(screen.getByText('KNOWLEDGE')).toBeTruthy();
    expect(screen.getByText('2/29')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name:/Bash/}));
    expect(practice.selectSkill).toHaveBeenCalledWith(skill);
});
