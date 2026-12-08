/** @file ClientPanelStack.test.tsx — Verifies panel resizing when single or paired panels are open. */
// @vitest-environment jsdom
import React, { act } from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientPanelStack } from './ClientPanelStack';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useHelpStore } from '../../stores/useHelpStore';
import { useClientPanelStackStore } from '../../stores/useClientPanelStackStore';
import { useUIStore } from '../../stores/useUIStore';
import { useCommandShopStore } from '../../stores/useCommandShopStore';

vi.mock('../Drawers/DrawerResizeHandle', () => ({
    DrawerResizeHandle: () => <div data-testid="drawer-resize-handle" />
}));

vi.mock('./GroupStatusWindow', () => ({
    default: () => <div data-testid="group-status-window">Group Window</div>
}));

vi.mock('./DesktopChatHistory', () => ({
    DesktopChatHistory: () => <div data-testid="desktop-chat-history">Chat History</div>
}));

vi.mock('../Help/HelpPanel', () => ({
    default: () => <div data-testid="help-panel">Help Panel</div>
}));

describe('ClientPanelStack', () => {
    beforeEach(() => {
        useSettingsStore.setState({ showGroupPanel: false, showChatWindow: false });
        useCommandShopStore.getState().closeCatalog();
        useHelpStore.setState({ isOpen: false });
        useUIStore.setState({ popoverState: null });
        useClientPanelStackStore.setState({
            order: ['entities', 'chat', 'actions', 'details', 'help'],
            weights: { entities: 1.2, chat: 1.15, actions: 1.45, details: 1.45, help: 1.4 },
            singleHeights: { entities: 1, chat: 1, actions: 1, details: 1, help: 1 },
            detailsOpen: true,
            detailsEnabled: true
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('renders a resize handle when details is the only open panel', () => {
        const { container } = render(<ClientPanelStack />);
        const handles = container.querySelectorAll('.client-panel-stack-resize-handle');
        expect(handles.length).toBe(1);
        expect(handles[0].getAttribute('aria-label')).toBe('Resize details panel height');
    });

    it('uses the chat slot for the shop and replaces it when chat opens', () => {
        useClientPanelStackStore.setState({ detailsEnabled: false });
        useCommandShopStore.getState().openCatalog();
        const { container, queryByTestId } = render(<ClientPanelStack />);
        expect(container.querySelector('#client-panel-shop-slot')?.getAttribute('data-active')).toBe('true');
        expect(queryByTestId('desktop-chat-history')).toBeNull();
        act(() => useSettingsStore.getState().setShowChatWindow(true));
        expect(useCommandShopStore.getState().browsing).toBe(false);
        expect(queryByTestId('desktop-chat-history')).not.toBeNull();
    });

    it('adjusts single panel height via arrow keys on the resize handle', () => {
        const { container } = render(<ClientPanelStack />);
        const handle = container.querySelector('.client-panel-stack-resize-handle') as HTMLElement;
        expect(handle).not.toBeNull();

        // Mock getBoundingClientRect
        const stack = container.querySelector('.client-panels-stack') as HTMLElement;
        const detailsSlot = container.querySelector('[data-client-panel-id="details"]') as HTMLElement;
        vi.spyOn(stack, 'getBoundingClientRect').mockReturnValue({ height: 1000 } as DOMRect);
        vi.spyOn(detailsSlot, 'getBoundingClientRect').mockReturnValue({ height: 988 } as DOMRect);

        act(() => {
            fireEvent.keyDown(handle, { key: 'ArrowUp' });
        });

        const storeRatio = useClientPanelStackStore.getState().singleHeights.details;
        expect(storeRatio).toBeLessThan(1);
    });

    it('renders handles between adjacent panels when multiple panels are open', () => {
        useSettingsStore.setState({ showGroupPanel: true, showChatWindow: true });
        const { container } = render(<ClientPanelStack />);
        const handles = container.querySelectorAll('.client-panel-stack-resize-handle');
        // entities, chat, details are open => 2 handles between the 3 panels
        expect(handles.length).toBe(2);
        expect(handles[0].getAttribute('aria-label')).toContain('entities and chat');
        expect(handles[1].getAttribute('aria-label')).toContain('chat and details');
    });
});
