/** @file MumeTwoPlayer.tsx - Player identity, condition and attached controls. */
import { useMumeTwoPlayer } from '../../hooks/useMumeTwoPlayer';
import type { useMumeTwoScene } from '../../hooks/useMumeTwoScene';

// --- Logic Section: Player column ---
export function MumeTwoPlayer({ scene }: { scene: ReturnType<typeof useMumeTwoScene> }) {
    const player = useMumeTwoPlayer();
    return <aside className="mume-two-player" aria-label="You">
        <button type="button" aria-expanded={scene.activeTarget?.id === scene.selfTarget.id}
            onClick={() => scene.openTarget(scene.selfTarget)} title="Equipment, inventory and character information">
            <span className="mume-two-roster-label">You</span>
            <strong>{player.name}</strong>
            <span className="mume-two-player-vitals">
                <span title="Health">{player.hp}</span>
                <span title="Mana">{player.mana}</span>
                <span title="Movement">{player.moves}</span>
            </span>
            <small>{[player.posture, player.mood, player.burden].filter(Boolean).join(' · ')}</small>
            {player.conditions.length > 0 && <small className="mume-two-effects">{player.conditions.join(' · ')}</small>}
        </button>
    </aside>;
}
