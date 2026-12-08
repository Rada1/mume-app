/** @file MumeTwoSelfState.tsx — Player state indicators and their side panel controls. */
import { useShallow } from 'zustand/react/shallow';
import { useGame } from '../../context/GameContext';
import { useVitalsStore } from '../../stores/useVitalsStore';
import type { PopoverState } from '../../types';
import { POSITION_OPTIONS, SPELL_SPEED_OPTIONS } from '../../utils/playerStateOptions';

type StateGroup = NonNullable<PopoverState['sceneSelfState']>;
const stanceOptions = POSITION_OPTIONS.filter(option => option.value !== 'sleeping');

// --- Shared state ---
const useSelfState = () => {
    const { position, isRiding, sneak } = useVitalsStore(useShallow(state => ({
        position: state.position, isRiding: state.isRiding, sneak: state.sneak,
    })));
    const game = useGame();
    return {
        sleeping: position === 'sleeping',
        stance: isRiding || position === 'mounted' ? 'riding' : position,
        sneaking: Boolean(sneak && sneak !== 'off'),
        spellSpeed: game.spellSpeed,
        executeCommand: game.executeCommand,
    };
};

// --- Card indicators ---
export const MumeTwoSelfStatus = ({ open, active }: { open: (group: StateGroup) => void; active?: StateGroup }) => {
    const { sleeping, stance, sneaking, spellSpeed } = useSelfState();
    return <div className="mume-two-self-status" role="group" aria-label="Your current state">
        <button type="button" aria-label={sleeping ? 'Stance' : `Stance: ${stance}`}
            aria-expanded={active === 'stance'} onClick={() => open('stance')}>{sleeping ? 'stance' : stance}</button>
        <button type="button" aria-expanded={active === 'sleep'} onClick={() => open('sleep')}>
            {sleeping ? 'sleeping' : 'awake'}
        </button>
        <button type="button" aria-expanded={active === 'casting'} onClick={() => open('casting')}>
            {spellSpeed ? `${spellSpeed} casting` : 'cast speed'}
        </button>
        {sneaking && <button type="button" aria-expanded={active === 'sneak'} onClick={() => open('sneak')}>sneaking</button>}
    </div>;
};

// --- Side panel choices ---
export const MumeTwoSelfStateMenu = ({ group }: { group: StateGroup }) => {
    const { sleeping, stance, spellSpeed, sneaking, executeCommand } = useSelfState();
    const run = (command: string) => executeCommand(command, false, false, false, false, { fromUi: true, shouldFocus: false });
    if (group === 'stance' && sleeping) return <p>Wake up to change stance.</p>;
    const options = group === 'stance' ? stanceOptions : SPELL_SPEED_OPTIONS;
    const selected = group === 'stance' ? stance : spellSpeed;
    return <div className="mobile-quick-target-actions" role="group"
        aria-label={{ stance: 'Stance', sleep: 'Sleep', casting: 'Casting speed', sneak: 'Sneaking' }[group]}>
        {group === 'sleep' ? <button type="button" onClick={() => run(sleeping ? 'wake' : 'sleep')}>
            {sleeping ? 'Wake' : 'Sleep'}
        </button> : group === 'sneak' ? <button type="button" onClick={() => run('sneak')}>
            {sneaking ? 'Stop sneaking' : 'Sneak'}
        </button> : <>
            {group === 'stance' && stance === 'riding' && <button type="button" onClick={() => run('dismount')}>Dismount</button>}
            {options.map(({ label, value, command }) => command && <button type="button" key={value}
                aria-pressed={value === selected} disabled={value === selected} onClick={() => run(command)}>
                {group === 'stance' ? command.charAt(0).toUpperCase() + command.slice(1) : label}
            </button>)}
        </>}
    </div>;
};
