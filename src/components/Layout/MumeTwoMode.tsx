/** @file MumeTwoMode.tsx — Editorial room scene with the original transcript available on demand. */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BookOpen, DoorClosed, LockKeyhole, ScrollText } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useMumeTwoScene } from '../../hooks/useMumeTwoScene';
import { useGameplayPagerStore } from '../../stores/useGameplayPagerStore';
import { useVitalsStore } from '../../stores/useVitalsStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { useGame, useVitals } from '../../context/GameContext';
import { useMobileHeaderTabs } from '../../hooks/useMobileHeaderTabs';
import { useWhoListRefresh } from '../../hooks/useWhoListRefresh';
import { Mapper } from '../Mapper/Mapper';
import { MobileHeaderTime } from '../HUD/MobileHeaderTime';
import { LogDockedInput } from '../HUD/LogDockedInput';
import { CommandGuidePanel } from '../HUD/CommandGuidePanel';
import { ConnectionStatusNotice } from '../HUD/ConnectionStatusNotice';
import { RoomLootQueue } from '../HUD/RoomLootQueue';
import Header from '../HUD/Header';
import MessageLog from '../Messages/MessageLog';
import ChatWindow from '../Messages/ChatTranscriptWindow';
import GearPanel from '../GearPanel';
import { MobileQuickTargetPopover } from '../Popovers/MobileQuickTargetPopover';
import { useMobileTargetWorkspaceSurface } from '../../hooks/useMobileTargetWorkspaceSurface';
import { MumeTwoSelfStateMenu, MumeTwoSelfStatus } from './MumeTwoSelfState';
import { MumeTwoSelfGear } from './MumeTwoSelfGear';
import { MumeTwoSceneText } from './MumeTwoSceneText';
import type { PopoverState } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import './MumeTwoMode.css';
import './MumeTwoCharacterCards.css';

const HelpPanel = lazy(() => import('../Help/HelpPanel'));

// --- Online players ---
const MumeTwoPlayers = ({ names, loaded, close }: { names: string[]; loaded: boolean; close: () => void }) => {
    const panel = useRef<HTMLElement>(null);
    useMobileTargetWorkspaceSurface(panel, true);
    return (
        <aside id="mume-two-players" ref={panel} popover="auto" className="mume-two-target-actions"
            aria-label="Online players" onToggle={event => {
                if (!event.currentTarget.matches(':popover-open')) close();
            }}>
            <header className="mume-two-target-header">
                <strong>Online players</strong>
                <button type="button" onClick={close}>Dismiss</button>
            </header>
            {names.length > 0 ? <ul className="mume-two-player-list">{names.map(name => <li key={name}>{name}</li>)}</ul>
                : <p role="status">{loaded ? 'No online players listed.' : 'Loading online players…'}</p>}
        </aside>
    );
};

// --- Player condition ---
const MumeTwoVitals = () => {
    const vitals = useVitalsStore(useShallow(state => ({
        hp: state.hpStatus || state.hp,
        mana: state.manaStatus || state.mana,
        move: state.moveStatus || state.move,
    })));
    return (
        <dl className="mume-two-vitals" aria-label="Your condition">
            <div><dt>Health</dt><dd>{vitals.hp}</dd></div>
            <div><dt>Mana</dt><dd>{vitals.mana}</dd></div>
            <div><dt>Movement</dt><dd>{vitals.move}</dd></div>
        </dl>
    );
};

// --- Room scene ---
const SceneTargetActions = ({ entry, close, stateGroup }: {
    entry: CommandActionTargetEntry; close: () => void; stateGroup?: PopoverState['sceneSelfState'];
}) => {
    const game = useGame();
    const vitals = useVitals();
    const panel = useRef<HTMLElement>(null);
    useMobileTargetWorkspaceSurface(panel, true);
    return (
        <section ref={panel} popover="auto" className="mume-two-target-actions"
            aria-label={`Actions for ${entry.label}`} onToggle={event => {
                if (!event.currentTarget.matches(':popover-open')) close();
            }}>
            {entry.scope === 'self' ? <>
                <header className="mume-two-target-header">
                    <strong>{entry.label}</strong>
                    <button type="button" onClick={close}>Dismiss</button>
                </header>
                {stateGroup ? <MumeTwoSelfStateMenu group={stateGroup} /> : <MumeTwoSelfGear />}
            </> : <MobileQuickTargetPopover entry={entry} controller={{ game, vitals }} close={close} inline />}
        </section>
    );
};

const MumeTwoScene = ({ scene, hidden }: { scene: ReturnType<typeof useMumeTwoScene>; hidden: boolean }) => (
        <article className="mume-two-scene" aria-label="Current room" hidden={hidden}>
            <MumeTwoSceneText className="mume-two-room-notice" text={scene.roomNotice} announce />
            <MumeTwoSceneText as="h1" text={scene.title || 'Waiting for room information'} />
            <MumeTwoSceneText className="mume-two-prose" text={scene.prose} />
            <MumeTwoSceneText className="mume-two-weather" text={scene.weather} announce />
            {scene.exits.length > 0 && (
                <nav className="mume-two-exits" aria-label="Room exits">
                    <span>Exits:</span>
                    {scene.exits.map(({ key, label, door }) => {
                        if (!door?.isClosed) return (
                            <button key={key} type="button" onClick={() => scene.move(key)} aria-label={`Go ${label.toLowerCase()}`}>
                                {label}
                            </button>
                        );
                        const verb = door.isLocked ? 'Unlock' : 'Open';
                        const Icon = door.isLocked ? LockKeyhole : DoorClosed;
                        return (
                            <span key={key} className="mume-two-closed-exit">
                                <span><strong>{label}</strong> · {door.isLocked ? 'Locked' : 'Closed'} {door.doorName || 'door'}</span>
                                <button type="button" aria-label={`${verb} ${label.toLowerCase()} door`}
                                    onClick={() => scene.move(`${verb.toLowerCase()} exit ${key}`)}>
                                    <Icon size={13} aria-hidden="true" />{verb} door
                                </button>
                            </span>
                        );
                    })}
                </nav>
            )}
            {scene.output.remoteSpeech && <p className="mume-two-remote-speech" aria-live="polite" style={{ color: scene.output.remoteSpeech.color }}>
                {scene.output.remoteSpeech.replyTo ? <button type="button"
                    onClick={() => scene.replyTo(scene.output.remoteSpeech?.replyTo)}>{scene.output.remoteSpeech.text}</button>
                    : scene.output.remoteSpeech.text}
            </p>}
            {(scene.title || scene.characters.length > 0 || scene.objects.length > 0) && (
                <ul className="mume-two-characters" aria-label="Room occupants and objects">
                    {[
                    ...scene.objects.map(object => ({
                        row: <li key={object.id} className="mume-two-objects">
                            <button type="button" data-arrived={scene.changes?.objects.added.some(entry => entry.id === object.id) || undefined}
                                aria-expanded={scene.activeTarget?.id === object.id}
                                onClick={() => scene.openTarget(object)}>{scene.objectRows.get(object.id)?.label ?? object.label}</button>
                            <span className="mume-two-presence"> {scene.objectRows.get(object.id)?.text ?? 'is here.'}</span>
                        </li>
                    })),
                    ...scene.characters.flatMap(character => {
                        if (scene.output.departures.some(departure => departure.targetId === character.id)) return [];
                        const action = scene.entityRows.get(character.id);
                        const opponent = scene.opponent?.id === character.id;
                        const presence = opponent ? 'is fighting you.' : scene.characterPresence.get(character.id) ?? 'is here.';
                        const targeted = scene.selectedTarget ? scene.selectedTarget.id === character.id : opponent;
                        const arrivalDirection = scene.output.arrivalDirections.get(character.id);
                        const arrived = Boolean(arrivalDirection || scene.changes?.characters.added.some(entry => entry.id === character.id));
                        return [{ row: (
                            <li key={character.id} className="mume-two-character-card"
                                data-opponent={targeted || undefined} data-fighting={opponent || undefined} data-arrived={arrived || undefined}>
                                <div className="mume-two-character-row">
                                    <div className="mume-two-character-heading">
                                        <button type="button" aria-expanded={scene.activeTarget?.id === character.id}
                                            onClick={() => scene.openTarget(character)}>{character.label}</button>
                                        <span className="mume-two-presence" data-impact={action?.impact} style={{ color: action?.color }}> {action?.text ?? (arrived
                                            ? arrivalDirection ? `has arrived from ${arrivalDirection}.` : 'has arrived.'
                                            : presence)}</span>
                                    </div>
                                    {opponent && scene.opponentStatus && <small className="mume-two-character-health">{scene.opponentStatus}</small>}
                                </div>
                            </li>
                        ) }];
                    }),
                    ...scene.output.departures.map(departure => ({
                        row: <li key={departure.id} className="mume-two-character-departure">
                            <strong>{departure.name}</strong> <em className={departure.injury ? 'mume-two-injury' : undefined}>{departure.action}</em>
                        </li>
                    })),
                    ...(scene.title ? [{
                        row: <li key="self" className="mume-two-character-card mume-two-self-card mume-two-character-row mume-two-self-row">
                        <div className="mume-two-character-heading">
                            <button type="button" aria-expanded={scene.activeTarget?.id === scene.selfTarget.id}
                                onClick={() => scene.openTarget(scene.selfTarget)}>You</button>
                            {scene.entityRows.get('self') ? <> <span className="mume-two-presence" style={{ color: scene.entityRows.get('self')?.color }}
                                data-impact={scene.entityRows.get('self')?.impact}>
                                {' '}{scene.entityRows.get('self')?.text}
                            </span></> : <> <span className="mume-two-presence">
                                {scene.opponentName ? `are fighting ${scene.opponentName}.` : 'are here.'}
                            </span></>}
                        </div>
                        <MumeTwoSelfStatus active={scene.request?.sceneSelfState}
                            open={group => scene.openTarget(scene.selfTarget, group)} />
                        <MumeTwoVitals />
                    </li> }] : []),
                    ].map(entry => entry.row)}
                </ul>
            )}
            {!scene.opponent && scene.opponentName && scene.opponentStatus &&
                <p className="mume-two-opponent">{scene.opponentName} · {scene.opponentStatus}</p>}
            {scene.output.activity.length > 0 && (
                <section className="mume-two-activity" aria-label="Recent activity">
                    <h2>Recent activity</h2>
                    <ul>{scene.output.activity.map(line => (
                        <li key={line.id} data-urgent={line.urgent || undefined} data-speech={line.speech || undefined}>{line.text}</li>
                    ))}</ul>
                </section>
            )}
            {scene.output.hint && <aside className="mume-two-room-hint" aria-label="Room hint">
                <strong>Hint</strong>
                {scene.output.hint.lines.map((line, index) => <p key={index}>{line}</p>)}
            </aside>}
        </article>
);

// --- Full-screen gameplay layout ---
export const MumeTwoMode = () => {
    const game = useGame();
    const { heldButton, heldButtonRef, setHeldButton } = useVitals();
    const scene = useMumeTwoScene();
    const [showTranscript, setShowTranscript] = useState(false);
    const [showPlayers, setShowPlayers] = useState(false);
    const refreshPlayers = useWhoListRefresh(game.whoList, game.executeCommand, true);
    const panels = useMobileHeaderTabs(game.viewport.isMobile, false, () => {});
    const commandRequest = useCommandPanelStore(state => state.openRequest);
    const setCommandsOpen = useCommandPanelStore(state =>
        game.viewport.isMobile ? state.setIsMobileGuideOpen : state.setIsOpen);
    const [initialCommandRequest] = useState(commandRequest);
    const showCommands = panels.isCommandPanelOpen && commandRequest !== initialCommandRequest;
    const manualPager = useGameplayPagerStore(state => state.active && !state.autoAdvance);
    const transcriptVisible = showTranscript || manualPager;
    useEffect(() => {
        if (transcriptVisible && scene.request) scene.closeTarget();
    }, [transcriptVisible, scene.request, scene.closeTarget]);
    const Icon = transcriptVisible ? BookOpen : ScrollText;
    return (
        <main className="mume-two-shell" aria-label="MUME 2.0">
            <Header hideTime />
            <ConnectionStatusNotice />
            <div className={`mume-two-spread${transcriptVisible ? ' showing-transcript' : ''}`}>
                {transcriptVisible ? (
                    <section className="mume-two-transcript message-log-container" aria-label="Transcript">
                        <MessageLog onLogClick={game.handleLogClick}
                            onPointerDown={game.handleLogPointerDown} onPointerUp={game.handleLogPointerUp} />
                    </section>
                ) : null}
                <MumeTwoScene scene={scene} hidden={transcriptVisible} />
                <aside className="mume-two-map" aria-label="Local map">
                    <div className="mume-two-map-caption">
                        <MobileHeaderTime />
                        {scene.zone && <span>{scene.zone}</span>}
                    </div>
                    <div className="mume-two-map-canvas">
                        <Mapper characterName={game.characterName || ''} isMobile={game.viewport.isMobile} isExpanded
                            heldButton={heldButton} heldButtonRef={heldButtonRef} setHeldButton={setHeldButton}
                            setCommandPreview={game.setCommandPreview} showMovementPad={false} />
                    </div>
                </aside>
            </div>
            {!showPlayers && !transcriptVisible && scene.activeTarget && scene.request &&
                <SceneTargetActions key={scene.request.sceneSelfState ?? scene.activeTarget.id} entry={scene.activeTarget}
                    stateGroup={scene.request.sceneSelfState} close={scene.closeTarget} />}
            <footer className="mume-two-footer">
                <div className="mume-two-toolbar">
                    <div className="mume-two-tools">
                        <RoomLootQueue isMobile={game.viewport.isMobile} executeCommand={game.executeCommand}
                            roomNpcs={game.roomNpcs} parser={game.parser} triggerHaptic={game.triggerHaptic} />
                        <button type="button" aria-expanded={showCommands}
                            onClick={() => setCommandsOpen(!showCommands)}>Commands</button>
                        <button type="button" aria-expanded={panels.isGearPanelOpen}
                            onClick={() => panels.toggleHeaderTab('gear')}>Gear</button>
                        <button type="button" aria-expanded={showPlayers} aria-controls={showPlayers ? 'mume-two-players' : undefined}
                            onClick={() => {
                                if (!showPlayers) {
                                    scene.closeTarget();
                                    refreshPlayers();
                                }
                                setShowPlayers(!showPlayers);
                            }}>Players</button>
                        {manualPager ? <span>Server viewer open</span> :
                            <button type="button" onClick={() => setShowTranscript(open => !open)}>
                                <Icon size={15} aria-hidden="true" />
                                {transcriptVisible ? 'Return to room' : 'Open transcript'}
                            </button>}
                    </div>
                </div>
                <LogDockedInput handleSend={game.handleSend} handleInputSwipe={game.handleInputSwipe}
                    commandPreview={game.commandPreview} />
            </footer>
            {showCommands && <aside className="mume-two-command-panel" aria-label="Commands">
                <CommandGuidePanel initialScope="room" onClose={() => setCommandsOpen(false)} />
            </aside>}
            {panels.isGearPanelOpen && <GearPanel />}
            {showPlayers && <MumeTwoPlayers names={[...new Set(game.whoList)]}
                loaded={Boolean(game.whoLines?.length)} close={() => setShowPlayers(false)} />}
            {panels.showChatWindow && <ChatWindow />}
            <Suspense fallback={null}><HelpPanel /></Suspense>
        </main>
    );
};
