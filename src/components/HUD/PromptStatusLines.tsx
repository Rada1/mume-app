/** @file PromptStatusLines.tsx — Compact in-log combat stats and state lines beneath the prompt on mobile. */
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useActiveVitals } from '../../stores/useActiveGameState';
import { ObsidianQuickSettings } from './ObsidianQuickSettings';
import { PromptCharacterActions } from './PromptCharacterActions';
import { PromptConditionGroups } from './PromptConditionGroups';
import { PromptVitalsAsciiBars } from './PromptVitalsAsciiBars';

// --- Render Section ---
export const PromptStatusLines = ({
    controller,
    tree,
    stance,
}: {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    stance: string | undefined;
}) => {
    const activeVitals = useActiveVitals();
    const canRefreshCombatStats = controller.game.gameState === 'playing' && !controller.game.isSpectateMode;
    const refreshCombatStats = () => {
        if (!canRefreshCombatStats) return;
        controller.game.executeCommand('stat');
    };

    return (
        <div className="retro-character-dock-inner retro-character-status">
            <div className="retro-character-footer-controls">
                <div className="retro-combat-stats-line" role="group" aria-label="Combat stats">
                    {[
                        ['OB', activeVitals.ob],
                        ['PB', activeVitals.pb],
                        ['DB', activeVitals.db],
                        ['Armor', activeVitals.armour],
                    ].map(([label, value]) => (
                        <span
                            key={String(label)}
                        >
                            <span>{label}:</span>
                            <strong>{value ?? '—'}</strong>
                        </span>
                    ))}
                    <button type="button" className="retro-stat-command" disabled={!canRefreshCombatStats} title="Run stat and refresh combat values" onClick={refreshCombatStats}>stat</button>
                </div>
                <div className="retro-vitals-score-row">
                    <PromptVitalsAsciiBars />
                    <button type="button" className="retro-score-command" disabled={!canRefreshCombatStats} title="Run score and refresh health, mana and movement" onClick={() => controller.game.executeCommand('score')}>score</button>
                </div>
                <PromptConditionGroups />
                <ObsidianQuickSettings controller={controller} tree={tree} stance={stance} embedded />
                <PromptCharacterActions controller={controller} />
                <div id="mobile-group-inline-slot" />
            </div>
        </div>
    );
};
