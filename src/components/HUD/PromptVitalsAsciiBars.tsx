/** @file PromptVitalsAsciiBars.tsx - Read-only HP, mana, and movement meters. */
import { useActiveVitals } from '../../stores/useActiveGameState';

// --- Logic Section ---
const STATUS_FRACTION: Record<string, number> = {
    healthy: 1, fine: 0.9, hurt: 0.7, wounded: 0.5, bad: 0.35, awful: 0.2, dying: 0.1,
    burning: 1, hot: 0.85, warm: 0.7, mild: 0.55, cool: 0.4, cold: 0.25, icy: 0.1,
    fresh: 1, tired: 0.65, slow: 0.4, weak: 0.25, fainting: 0.1, exhausted: 0.05,
};

const getFraction = (value: number, max: number, status?: string | null): number | null => {
    if (max > 0) return Math.max(0, Math.min(1, value / max));
    const key = status?.trim().toLowerCase() || '';
    return key in STATUS_FRACTION ? STATUS_FRACTION[key] : null;
};

const fallbackStatus = (key: string, fraction: number): string => {
    const tiers: [number, string][] = key === 'HP'
        ? [[0.9, 'Healthy'], [0.7, 'Hurt'], [0.5, 'Wounded'], [0.35, 'Bad'], [0.2, 'Awful'], [0, 'Dying']]
        : key === 'MN'
            ? [[0.85, 'Burning'], [0.7, 'Hot'], [0.55, 'Warm'], [0.4, 'Cool'], [0.25, 'Cold'], [0, 'Icy']]
            : [[0.65, 'Fresh'], [0.4, 'Tired'], [0.25, 'Slow'], [0.1, 'Weak'], [0, 'Exhausted']];
    return tiers.find(([threshold]) => fraction >= threshold)?.[1] || 'Dying';
};

// --- Render Section ---
export const PromptVitalsAsciiBars = () => {
    const vitals = useActiveVitals();
    const hasMana = vitals.maxMana > 0 || Boolean(vitals.manaStatus?.trim());
    const entries = [
        { key: 'HP', value: vitals.hp, max: vitals.maxHp, status: vitals.hpStatus },
        ...(hasMana ? [{ key: 'MN', value: vitals.mana, max: vitals.maxMana, status: vitals.manaStatus }] : []),
        { key: 'MV', value: vitals.move, max: vitals.maxMove, status: vitals.moveStatus },
    ].map(entry => {
        const fraction = getFraction(entry.value, entry.max, entry.status);
        const status = entry.status?.trim();
        const label = status
            ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()
            : fraction === null ? '—' : fallbackStatus(entry.key, fraction);
        return { ...entry, label, fraction };
    });

    return <div className="retro-vitals-bars-line" role="group" aria-label="Vital conditions">
        {entries.map(entry => {
            const pct = entry.fraction !== null ? Math.round(entry.fraction * 100) : null;
            const isLow = entry.key === 'HP' && entry.fraction !== null && entry.fraction < 0.65;
            return (
                <span key={entry.key} className="vital-readout" role="img"
                    data-vital-kind={entry.key === 'HP' ? 'health' : entry.key === 'MN' ? 'mana' : 'move'}
                    data-vital-low={isLow ? 'true' : undefined}
                    aria-label={`${entry.key}: ${entry.label}`}
                    title={entry.max > 0 ? `${entry.key}: ${entry.value}/${entry.max}` : `${entry.key}: ${entry.label}`}
                >
                    <span className="retro-vital-head">
                        <span className="retro-vital-label">{entry.key}</span>
                        <span className="retro-vital-pct">{pct !== null ? `${pct}%` : '—'}</span>
                    </span>
                    <span className="retro-vital-meter" data-known={entry.fraction !== null} aria-hidden="true">
                        <span style={{ width: `${pct ?? 0}%` }} />
                    </span>
                </span>
            );
        })}
    </div>;
};
