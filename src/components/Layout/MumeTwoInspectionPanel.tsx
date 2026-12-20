/** @file MumeTwoInspectionPanel.tsx - One attached action menu for clicked and typed targets. */
import { useEffect, useState } from 'react';
import { useUIStore } from '../../stores/useUIStore';
import { useCorpseContentsStore } from '../../stores/useCorpseContentsStore';
import { useGame, useVitals } from '../../context/GameContext';
import { useMumeTwoInspectionStore } from '../../stores/useMumeTwoInspectionStore';
import { useWhoListRefresh } from '../../hooks/useWhoListRefresh';
import { MumeTwoSelfGear } from './MumeTwoSelfGear';
import { MobileQuickTargetPopover } from '../Popovers/MobileQuickTargetPopover';
import { CapturedDetailsCard } from '../Popovers/StandardMenu/CapturedDetailsCard';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { sanitizeMumeHtml } from '../../utils/securityUtils';

// --- Logic Section: Scene target and captured response ---
export const MumeTwoInspectionPanel = ({ entry, close }: { entry: CommandActionTargetEntry; close: () => void }) => {
    const popover = useUIStore(state => state.popoverState);
    const game = useGame();
    const vitals = useVitals();
    const typed = useMumeTwoInspectionStore();
    const linked = popover?.sceneTypedId === typed.id && popover.sceneInspectionCommand === typed.command;
    const captured = useCorpseContentsStore(state => state.contents[`quick-target:${game.roomNum}:${entry.id}:scene`]);
    const gearView = linked && typed.view !== 'examine' && typed.view !== 'consider' &&
        typed.view !== 'who' && typed.view !== 'where' ? typed.view : undefined;
    const lines = popover?.capturedExamineLines ?? (linked ? typed.lines : captured?.map(line => line.html || line.text));
    const considering = popover?.isCapturingConsider || popover?.capturedConsiderLines !== undefined;

    return <aside className="mume-two-inspection-panel mume-two-panel" aria-label={entry.label}>
        {entry.scope === 'self' ? <>
            <header className="mume-two-target-header"><strong>{game.characterName || 'You'}</strong>
                <button type="button" onClick={close}>Dismiss</button></header>
            <MumeTwoSelfGear key={popover?.sceneTypedId} initialView={gearView} />
        </> : <>
            <div className="mume-two-panel-actions">
                <MobileQuickTargetPopover entry={entry} controller={{ game, vitals }} close={close} inline persistent externalInspection />
            </div>
            {considering ? <CapturedDetailsCard considerLines={popover?.capturedConsiderLines}
                isCapturingConsider={popover?.isCapturingConsider} />
                : (linked ? typed.pending : popover?.isCapturingExamine) ? <p>Examining {entry.label}.</p>
                : lines?.map((line, index) => <p key={index} dangerouslySetInnerHTML={{ __html: sanitizeMumeHtml(line) }} />)}
        </>}
    </aside>;
};

// --- Logic Section: Player lists have their own dock ---
export function MumeTwoPlayerLists() {
    const game = useGame();
    const typed = useMumeTwoInspectionStore();
    const [view, setView] = useState<'who' | 'where'>('who');
    const refreshWho = useWhoListRefresh(game.whoList, game.executeCommand, true);
    useEffect(() => {
        if (typed.view === 'who' || typed.view === 'where') setView(typed.view);
    }, [typed.id, typed.view]);
    const whoLines = game.whoLines.map(line => line.html || line.text);
    const whereLines = game.whereLines.map(line => line.html || line.text);
    return <aside className="mume-two-inspection-panel mume-two-panel" aria-label="Player lists">
        <nav className="mume-two-inspection-tabs" aria-label="Player list views">
            <button type="button" aria-pressed={view === 'who'} onClick={() => { setView('who'); refreshWho(); }}>Who</button>
            <button type="button" aria-pressed={view === 'where'} onClick={() => {
                setView('where');
                game.executeCommand('where', true, true, false, true, { fromUi: true, shouldFocus: false });
            }}>Where</button>
        </nav>
        {view === 'who' ? <CapturedDetailsCard whoLines={whoLines.length ? whoLines : game.whoList} />
            : <CapturedDetailsCard whereLines={whereLines} />}
    </aside>;
}
