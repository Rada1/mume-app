/** @file DesktopChatHistory.tsx — Parley history in the desktop client panel stack. */
import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useChatComposerRequestStore } from '../../stores/useChatComposerRequestStore';
import { useInputStore } from '../../stores/useInputStore';
import { ParleyHistory } from './ParleyHistory';
import './ChatTranscriptWindow.css';

// --- Desktop History Panel ---
export function DesktopChatHistory() {
    const setShowChatWindow = useSettingsStore(state => state.setShowChatWindow);
    return (
        <aside className="docked-panel chat-window-panel chat-transcript-panel client-panel-stack-item" aria-label="Chat history">
            <header className="chat-transcript-header popover-inspection-panel-heading">
                <span className="client-panel-heading-label">Chat</span>
            </header>
            <ParleyHistory onClose={() => setShowChatWindow(false)} onReply={({ command, target }) => {
                useChatComposerRequestStore.getState().requestComposer(command, target, useInputStore.getState().input);
            }} />
        </aside>
    );
}
