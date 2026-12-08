/** @file MumeTwoSelfGear.tsx — Equipment and inventory inside the MUME 2.0 You panel. */
import { useMemo, useState } from 'react';
import { useGame, useVitals } from '../../context/GameContext';
import { usePanelData } from '../../hooks/usePanelData';
import { getCommandGearActionTargets } from '../../objects/commandActionTargetModel';
import { ItemConditionText } from '../Messages/ItemConditionText';
import { MobileQuickTargetPopover } from '../Popovers/MobileQuickTargetPopover';
import '../Popovers/MumeTwoInspection.css';

const views = ['equipment', 'inventory'] as const;

// --- Gear snapshots ---
export const MumeTwoSelfGear = () => {
    const game = useGame();
    const vitals = useVitals();
    const { eqLines, inventoryLines } = game;
    const { status, request } = usePanelData();
    const [view, setView] = useState<(typeof views)[number]>();
    const [selectedId, setSelectedId] = useState<string>();
    const targets = useMemo(() => getCommandGearActionTargets(eqLines, inventoryLines), [eqLines, inventoryLines]);
    const rows = view ? targets.filter(entry => entry.group === (view === 'equipment' ? 'worn' : 'inventory')) : [];
    const selected = rows.find(entry => entry.id === selectedId);
    return <>
        <div className="mobile-quick-target-actions" aria-label="Your gear">
            {views.map(kind => <button type="button" key={kind} aria-pressed={view === kind} onClick={() => {
                setView(kind);
                setSelectedId(undefined);
                request(kind);
            }}>{kind === 'equipment' ? 'Equipment' : 'Inventory'}</button>)}
        </div>
        {view && <section className="mume-two-inspection mume-two-examine" aria-label={view} aria-live="polite">
            {selected ? <MobileQuickTargetPopover key={selected.id} entry={selected} controller={{ game, vitals }}
                close={() => setSelectedId(undefined)} inline embedded />
            : rows.length > 0 ? <ul className="mume-two-self-gear-list">
                {rows.map(({ id, gearRow }) => gearRow && <li key={id}>
                    <button type="button" onClick={() => setSelectedId(id)}>
                        {view === 'equipment' && <span className="mume-two-self-gear-slot">{gearRow.slotLabel || 'Worn'}</span>}
                        <span>{[gearRow.article, gearRow.name].filter(Boolean).join(' ')}</span>
                        {gearRow.condition && <small><ItemConditionText content={gearRow.condition} /></small>}
                    </button>
                </li>)}
            </ul> : <p className="mume-two-examine-empty">
                {status[view] === 'loading' ? 'Loading…' : status[view] === 'ready'
                    ? view === 'equipment' ? 'Nothing equipped.' : 'Nothing carried.'
                    : 'Select again to load this list.'}
            </p>}
        </section>}
    </>;
};
