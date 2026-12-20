/** @file PromptMovementToggles.tsx — Compact sneak, climb, and swim state toggles beside the prompt. */
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useActiveVitals } from '../../stores/useActiveGameState';

// --- Toggle definitions ---
const isActiveFlag = (value: string | null | undefined): boolean =>
    Boolean(value) && !/^(?:no|off|false|none)$/i.test(value.trim());

export const PromptMovementToggles = ({
    controller,
    inline = false,
}: {
    controller: ReturnType<typeof useCommandTreeController>;
    inline?: boolean;
}) => {
    const activeVitals = useActiveVitals();
    const enabled = controller.game.gameState === 'playing' && !controller.game.isSpectateMode;
    const compactLandscape = Boolean(controller.game.viewport?.isMobile && controller.game.viewport?.isLandscape);

    const toggles = [
        { id: 'sneak', label: compactLandscape ? 'Snk' : 'Sneak', fullLabel: 'Sneak', active: isActiveFlag(activeVitals.sneak) },
        { id: 'climb', label: compactLandscape ? 'Clb' : 'Climb', fullLabel: 'Climb', active: isActiveFlag(activeVitals.climb) },
        { id: 'swim', label: compactLandscape ? 'Swm' : 'Swim', fullLabel: 'Swim', active: Boolean(activeVitals.isSwimming) },
    ];

    const run = (command: string) => {
        controller.game.triggerHaptic?.(15);
        controller.game.executeCommand(command);
    };

    const buttons = toggles.map(toggle => (
        <button
            key={toggle.id}
            type="button"
            disabled={!enabled}
            data-tone={toggle.active ? 'active' : undefined}
            aria-pressed={toggle.active}
            aria-label={`${toggle.fullLabel}: ${toggle.active ? 'on' : 'off'}`}
            title={`${toggle.fullLabel}: ${toggle.active ? 'on' : 'off'}`}
            onClick={() => run(toggle.id)}
        >
            <span>{toggle.label}</span>
            <strong>{toggle.active && <i className="obsidian-state-dot" aria-hidden="true" />}{toggle.active ? 'on' : 'off'}</strong>
        </button>
    ));

    if (inline) return <>{buttons}</>;

    return (
        <div className="obsidian-quick-settings prompt-movement-toggles" role="group" aria-label="Movement toggles">
            <div className="obsidian-quick-settings-row">
                {buttons}
            </div>
        </div>
    );
};
