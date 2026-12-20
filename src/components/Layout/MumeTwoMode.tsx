/** @file MumeTwoMode.tsx — Editorial room scene with the original transcript available on demand. */
import { lazy, Suspense, useEffect, useState } from 'react';
import { BookOpen, DoorClosed, LockKeyhole, ScrollText } from 'lucide-react';
import { useMumeTwoScene } from '../../hooks/useMumeTwoScene';
import { useGameplayPagerStore } from '../../stores/useGameplayPagerStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { useGame, useVitals } from '../../context/GameContext';
import { useMobileHeaderTabs } from '../../hooks/useMobileHeaderTabs';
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
import { useInspectionAnchor } from '../../hooks/useInspectionAnchor';
import { useTypedScenePanel } from '../../hooks/useTypedScenePanel';
import { useLingeringRoster } from '../../hooks/useLingeringRoster';
import { useMumeTwoLiveLog } from '../../hooks/useMumeTwoLiveLog';
import { MumeTwoSceneText } from './MumeTwoSceneText';
import { MumeTwoLiveLog } from './MumeTwoLiveLog';
import { MumeTwoPlayer } from './MumeTwoPlayer';
import { MumeTwoInspectionPanel, MumeTwoPlayerLists } from './MumeTwoInspectionPanel';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import './MumeTwoMode.css';
import './MumeTwoPanels.css';
import './MumeTwoRoster.css';
import './MumeTwoCharacterCards.css';
import './MumeTwoLayout.css';

const HelpPanel = lazy(() => import('../Help/HelpPanel'));
type MumeTwoPopover = 'players';

// --- Room scene ---
const SceneTargetActions = ({ entry, close }: { entry: CommandActionTargetEntry; close: () => void }) => {
    const panel = useInspectionAnchor();
    return (
        <section ref={panel} popover="auto" className="mume-two-target-actions"
            aria-label={`Actions for ${entry.label}`} onToggle={event => {
                if (!event.currentTarget.matches(':popover-open')) close();
            }}>
            <MumeTwoInspectionPanel entry={entry} close={close} />
        </section>
    );
};

const MumeTwoScene = ({ scene, hidden }: { scene: ReturnType<typeof useMumeTwoScene>; hidden: boolean }) => {
    const roster = useLingeringRoster(scene.roomKey, scene.characters);
    return (
        <article className="mume-two-scene" aria-label="Current room" hidden={hidden}>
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
            <div className="mume-two-room-body">
                {scene.title && <section className="mume-two-room-roster" aria-label="Room occupants and objects">
                    <div className="mume-two-roster-row" aria-label="People in the room">
                        <span className="mume-two-roster-label">People</span>
                        <div className="mume-two-roster-items">
                            {roster.map(({ character, until }) => (
                                <div className="mume-two-actor" data-departed={until !== undefined || undefined} key={character.id}>
                                    <button disabled={until !== undefined} data-arrived={scene.changes?.characters.added.some(item => item.id === character.id) || undefined} type="button"
                                        data-opponent={scene.opponent?.id === character.id || undefined}
                                        aria-expanded={scene.activeTarget?.id === character.id}
                                        onClick={() => scene.openTarget(character)}>
                                        <span>{character.label}</span>
                                        {!until && scene.characterPresence.get(character.id) &&
                                            <> <small>{scene.characterPresence.get(character.id)}</small></>}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="mume-two-roster-row" aria-label="Objects in the room">
                        <span className="mume-two-roster-label">Objects</span>
                        <div className="mume-two-roster-items">
                            {scene.objects.map(object => (
                                <button key={object.id} data-arrived={scene.changes?.objects.added.some(item => item.id === object.id) || undefined} type="button"
                                    aria-expanded={scene.activeTarget?.id === object.id}
                                    onClick={() => scene.openTarget(object)}>
                                    {scene.objectRows.get(object.id)?.label ?? object.label}
                                    {scene.objectRows.get(object.id)?.text && <> <small>{scene.objectRows.get(object.id)?.text}</small></>}
                                </button>
                            ))}
                        </div>
                    </div>
                    {scene.activeTarget?.id.startsWith('scene-subject:') &&
                        <button type="button" aria-expanded="true" onClick={scene.closeTarget}>
                            {scene.activeTarget.label}
                        </button>}
                </section>}
                <MumeTwoPlayer scene={scene} />
            </div>
        </article>
    );
};

// --- Full-screen gameplay layout ---
export const MumeTwoMode = () => {
    const game = useGame();
    const { heldButton, heldButtonRef, setHeldButton } = useVitals();
    const scene = useMumeTwoScene();
    const { events } = useMumeTwoLiveLog();
    const [hideLog, setHideLog] = useState(false);
    const [showTranscript, setShowTranscript] = useState(false);
    const [openPopover, setOpenPopover] = useState<MumeTwoPopover | null>(null);
    useTypedScenePanel(scene, setOpenPopover, setShowTranscript);
    const panels = useMobileHeaderTabs(game.viewport.isMobile, false, () => {});
    const commandRequest = useCommandPanelStore(state => state.openRequest);
    const setCommandsOpen = useCommandPanelStore(state =>
        game.viewport.isMobile ? state.setIsMobileGuideOpen : state.setIsOpen);
    const [initialCommandRequest] = useState(commandRequest);
    const showCommands = panels.isCommandPanelOpen && commandRequest !== initialCommandRequest;
    const manualPager = useGameplayPagerStore(state => state.active && !state.autoAdvance);
    const transcriptVisible = showTranscript || manualPager;
    const togglePopover = (popover: MumeTwoPopover) => {
        setOpenPopover(current => current === popover ? null : popover);
    };
    useEffect(() => {
        if (transcriptVisible && scene.request) scene.closeTarget();
    }, [transcriptVisible, scene.request, scene.closeTarget]);
    useEffect(() => {
        if (scene.activeTarget) setOpenPopover(null);
    }, [scene.activeTarget?.id]);
    const Icon = transcriptVisible ? BookOpen : ScrollText;
    return (
        <main className="mume-two-shell" aria-label="MUME 2.0">
            <Header hideTime />
            <ConnectionStatusNotice />
            <div className={`mume-two-spread${transcriptVisible ? ' showing-transcript' : ''}${hideLog ? ' log-hidden' : ''}`}>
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
                {!transcriptVisible && !hideLog && <div className="mume-two-event-area">
                    <MumeTwoLiveLog normal={events} />
                </div>}
                <aside className="mume-two-panel-dock" aria-label="Panel popovers" hidden={transcriptVisible}>
                    <nav className="mume-two-panel-switcher" aria-label="Open panels">
                        <button type="button" aria-expanded={openPopover === 'players'}
                            aria-controls="mume-two-players-popover"
                            onClick={() => togglePopover('players')}>Who / Where</button>
                    </nav>
                    <div className="mume-two-popover-surface" hidden={!openPopover}>
                        <div id="mume-two-players-popover" hidden={openPopover !== 'players'}>
                            <MumeTwoPlayerLists />
                        </div>
                    </div>
                </aside>
            </div>
            {!transcriptVisible && scene.activeTarget && scene.request &&
                <SceneTargetActions key={scene.activeTarget.id} entry={scene.activeTarget}
                    close={scene.closeTarget} />}
            <footer className="mume-two-footer">
                <div className="mume-two-toolbar">
                    <div className="mume-two-tools">
                        <RoomLootQueue isMobile={game.viewport.isMobile} executeCommand={game.executeCommand}
                            roomNpcs={game.roomNpcs} parser={game.parser} triggerHaptic={game.triggerHaptic} />
                        <button type="button" aria-expanded={showCommands}
                            onClick={() => setCommandsOpen(!showCommands)}>Commands</button>
                        <button type="button" aria-expanded={panels.isGearPanelOpen}
                            onClick={() => panels.toggleHeaderTab('gear')}>Gear</button>
                        {!transcriptVisible && <button type="button" aria-expanded={!hideLog}
                            onClick={() => setHideLog(hidden => !hidden)}>{hideLog ? 'Show log' : 'Hide log'}</button>}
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
            {panels.showChatWindow && <ChatWindow />}
            <Suspense fallback={null}><HelpPanel /></Suspense>
        </main>
    );
};
