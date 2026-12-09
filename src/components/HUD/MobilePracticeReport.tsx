/** @file MobilePracticeReport.tsx - Desktop-style practice browser in the mobile report space. */
import React, { useEffect } from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useCommandTreePracticeTargets } from '../../hooks/useCommandTreePracticeTargets';
import { CommandPracticeTargets } from './CommandPracticeTargets';
import { CommandPracticeActions } from './CommandPracticeActions';
import './MobilePracticeReport.css';

// --- Shared practice browser ---
export const MobilePracticeReport = ({ controller, onClose }: {
    controller: ReturnType<typeof useCommandTreeController>; onClose: () => void;
}) => {
    const practice = useCommandTreePracticeTargets(controller);
    useEffect(() => { controller.practice.browse(); }, []);
    const status = !practice.guild.hasGuildmaster ? 'Known skills' : practice.guild.available
        ? `${practice.guild.sessionsLeft} sessions left` : 'Checking guild training.';
    return <section className="mobile-practice-report is-retro-practice" aria-label="Practice report">
        <header className="mobile-practice-header"><span>{status}</span>
            <button className="mobile-practice-close" type="button" aria-label="Close practice" onClick={onClose}>x</button>
        </header>
        <div className="mobile-practice-lines"><CommandPracticeTargets practice={practice} embedded /></div>
        <CommandPracticeActions practice={practice} isHelpMode={controller.isHelpMode} onRequestHelp={controller.executeHelp} />
    </section>;
};
