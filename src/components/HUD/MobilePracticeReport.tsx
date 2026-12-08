/** @file MobilePracticeReport.tsx - Server practice report above the live log. */
import React, { useEffect, useState } from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { stripAnsiCodes } from '../../utils/ansi';
import './MobilePracticeReport.css';

// --- Report and skill actions ---
export const MobilePracticeReport = ({ controller, onClose }: {
    controller: ReturnType<typeof useCommandTreeController>; onClose: () => void;
}) => {
    const [selected, setSelected] = useState<string | null>(null);
    useEffect(() => { controller.practice.browse(); }, []);
    const lines = controller.ui.practiceLines || [];
    const skills = controller.game.practice?.practiceData?.skills || [];
    const chooseSkill = (text: string) => {
        const clean = stripAnsiCodes(text).trim().toLowerCase();
        return skills.find(skill => clean === skill.name.toLowerCase() || clean.startsWith(`${skill.name.toLowerCase()} `))?.name;
    };
    return <section className="mobile-practice-report" aria-label="Practice report">
        <button className="mobile-practice-close" type="button" aria-label="Close practice" onClick={onClose}>×</button>
        <div className="mobile-practice-lines">{lines.length ? lines.map(line => {
            const skill = chooseSkill(line.text);
            return <div key={line.id} className={skill ? 'mobile-practice-skill' : undefined} onClick={() => {
                if (skill) { controller.game.triggerHaptic?.(12); setSelected(selected === skill ? null : skill); }
            }}><span className={selected === skill && skill ? 'is-selected' : undefined}>{line.text}</span></div>;
        }) : <p>Loading practice list.</p>}</div>
        {selected && <div className="mobile-practice-actions" role="group" aria-label={`Actions for ${selected}`}>
            {['practice', 'help'].map(command => <button type="button" key={command} onClick={() => {
                executeCommandPanelInput(controller.game, `${command} ${selected}`);
                setSelected(null);
            }}>{command === 'practice' ? 'Practice' : 'Help'}</button>)}
        </div>}
    </section>;
};
