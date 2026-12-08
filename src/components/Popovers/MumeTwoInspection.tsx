/** @file MumeTwoInspection.tsx — Structured description, equipment, and carrying details for Examine. */
import type { getSceneInspection } from '../../hooks/quickTargetInspectionRows';
import { ItemConditionText } from '../Messages/ItemConditionText';
import './MumeTwoInspection.css';

const slotLabel = (slot: string) => {
    if (/^wielded$/i.test(slot)) return 'Weapon';
    return slot.replace(/^worn (?:as |around |on |about |over |upon )?/i, '');
};

// --- Examine result ---
export const MumeTwoInspection = ({ result }: { result: ReturnType<typeof getSceneInspection> }) => (
    <div className="mume-two-examine">
        {result.description.map((line, index) => <p key={index}>{line}</p>)}
        {result.equipment.length > 0 && <section aria-label="Equipment">
            <h3>Equipment</h3>
            <dl>{result.equipment.map((item, index) => <div key={index}>
                <dt>{slotLabel(item.slot)}</dt>
                <dd><ItemConditionText content={item.text} /></dd>
            </div>)}</dl>
        </section>}
        {result.hasCarrying && <section aria-label="Carrying">
            <h3>Carrying</h3>
            {result.carrying.length ? <ul>{result.carrying.map((line, index) =>
                <li key={index}>{line}</li>)}</ul> : <p className="mume-two-examine-empty">Nothing carried.</p>}
        </section>}
    </div>
);
