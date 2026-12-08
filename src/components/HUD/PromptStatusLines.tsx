/** @file PromptStatusLines.tsx — Compact in-log combat stats and state lines beneath the prompt on mobile. */
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useActiveVitals } from '../../stores/useActiveGameState';
import { ObsidianQuickSettings } from './ObsidianQuickSettings';
import { PromptCharacterActions } from './PromptCharacterActions';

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
                        <button
                            key={String(label)}
                            type="button"
                            disabled={!canRefreshCombatStats}
                            title="Run stat and show its output in the log"
                            onClick={refreshCombatStats}
                        >
                            <span>{label}:</span>
                            <strong>{value ?? '—'}</strong>
                        </button>
                    ))}
                </div>
                <ObsidianQuickSettings controller={controller} tree={tree} stance={stance} embedded />
                <PromptCharacterActions controller={controller} />
                <div id="mobile-group-inline-slot" />
            </div>
        </div>
    );
};
