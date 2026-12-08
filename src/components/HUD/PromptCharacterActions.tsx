/** @file PromptCharacterActions.tsx - Quick reports and character history beside the prompt. */
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import './PromptCharacterActions.css';

// --- Prompt actions ---
export const PromptCharacterActions = ({ controller }: { controller: ReturnType<typeof useCommandTreeController> }) => {
    const enabled = controller.game.gameState === 'playing' && !controller.game.isSpectateMode;
    const run = (command: string) => {
        controller.game.triggerHaptic?.(15);
        controller.game.executeCommand(command);
    };
    return <div className="prompt-character-actions" role="group" aria-label="Character reports">
        <button type="button" disabled={!enabled} onClick={() => run('stat')}>stat</button>
        <button type="button" disabled={!enabled} onClick={() => run('score')}>score</button>
        {[['info', 'info'], ['practice', 'practice'], ['history', 'history'], ['achievement', 'achievements'], ['quest', 'quests']].map(([command, label]) =>
            <button key={command} type="button" disabled={!enabled} onClick={() => run(command)}>{label}</button>)}
    </div>;
};
