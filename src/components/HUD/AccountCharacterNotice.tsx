/** @file AccountCharacterNotice.tsx — Prominent server feedback for blocked character entry. */
import { useGame } from '../../context/GameContext';
import './AccountCharacterNotice.css';

// --- Account feedback ---
export function AccountCharacterNotice({ classic = false }: { classic?: boolean }) {
    const { accountState, setAccountState } = useGame();
    const notice = accountState.characterLoginNotice;
    if (!notice || accountState.stage !== 'account-menu') return null;
    return <div className={`account-character-notice${classic ? ' is-classic' : ''}`} role="alert">
        <div><strong>{notice.kind === 'wait' ? 'Character login delayed' : 'Character already online'}</strong>
            <p>{notice.message}</p></div>
        <button type="button" aria-label="Dismiss character login notice"
            onClick={() => setAccountState(previous => ({ ...previous, characterLoginNotice: undefined }))}>×</button>
    </div>;
}
