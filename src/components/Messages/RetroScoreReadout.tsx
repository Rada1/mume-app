/** @file Renders compact character readouts in the transcript. */

import { stripAnsiCodes } from '../../utils/ansi';

// --- Logic Section ---

type Reading = readonly [label: string, value: string, max?: string];
const vitalLabels = new Map([['Health', 'HP'], ['Mana', 'MN'], ['Movement', 'MV']]);

export function getRetroScoreReadings(text: string): Reading[] | null {
    const line = stripAnsiCodes(text).trim();
    const vitals = line.match(
        /^(\d+)[/(](\d+)\)?\s+hits?(?:,?\s+(\d+)[/(](\d+)\)?\s+mana)?,?\s+and\s+(\d+)[/(](\d+)\)?\s+moves\.?$/i
    );
    if (vitals) {
        const [, health, maxHealth, mana, maxMana, movement, maxMovement] = vitals;
        const readings: Reading[] = [['Health', health, maxHealth]];
        if (mana !== undefined) readings.push(['Mana', mana, maxMana]);
        readings.push(['Movement', movement, maxMovement]);
        return readings;
    }

    const practice = line.match(/^You have ([\d,]+) practice sessions? left\.?$/i);
    return practice ? [['Practice sessions left', practice[1]]] : null;
}

export function RetroScoreReadout({ readings }: { readings: NonNullable<ReturnType<typeof getRetroScoreReadings>> }) {
    const hasVitals = readings.some(([, , max]) => max !== undefined);
    return (
        <div className={`retro-score-readout${hasVitals ? ' retro-score-vitals' : ''}`}>
            {readings.map(([label, value, max]) => {
                const maximum = Number(max);
                const fraction = maximum > 0 ? Math.min(1, Number(value) / maximum) : 0;
                return (
                    <div className="retro-score-reading" key={label} data-score-vital={max ? label.toLowerCase() : undefined}>
                        <div className="retro-score-label" title={max ? label : undefined}>
                            {max ? vitalLabels.get(label) ?? label : label}
                        </div>
                        <div className="retro-score-value">{max ? `${value} / ${max}` : value}</div>
                        {max && (
                            <div className="retro-score-track" aria-hidden="true">
                                <div className="retro-score-fill" style={{ inlineSize: `${fraction * 100}%` }} />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
