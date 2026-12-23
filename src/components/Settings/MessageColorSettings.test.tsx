// @vitest-environment jsdom
/** @file MessageColorSettings.test.tsx — Message color editing and default restoration. */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { MessageColorSettings } from './MessageColorSettings';

// --- Logic Section ---
beforeEach(() => { useSettingsStore.setState({ messageColorOverrides: {}, neutralCommText: false, combatWordEmphasis: false, normalLogOpacity: 50 }); });
afterEach(() => { cleanup(); useSettingsStore.setState({ messageColorOverrides: {}, neutralCommText: false, combatWordEmphasis: false, normalLogOpacity: 50 }); });

describe('message colors', () => {
    it('saves and restores individual vital colors', () => {
        render(<MessageColorSettings />);
        fireEvent.change(screen.getByLabelText('HP vital color'), { target: { value: '#123456' } });
        fireEvent.change(screen.getByLabelText('Mana vital color'), { target: { value: '#abcdef' } });
        expect(useSettingsStore.getState().messageColorOverrides).toMatchObject({ 'vital-health': '#123456', 'vital-mana': '#abcdef' });
        fireEvent.click(screen.getByLabelText('Restore default HP vital color'));
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ 'vital-mana': '#abcdef' });
    });
    it('sets the normal log text opacity', () => {
        useSettingsStore.setState({ normalLogOpacity: 50 });
        render(<MessageColorSettings />);
        const slider = screen.getByRole('slider', { name: /Normal log text opacity/ });
        fireEvent.change(slider, { target: { value: '75' } });
        expect(useSettingsStore.getState().normalLogOpacity).toBe(75);
        expect(screen.getByText('75%')).toBeTruthy();
    });
    it('toggles combat hit and body word emphasis', () => {
        render(<MessageColorSettings />);
        const toggle = screen.getByRole('switch', { name: 'Emphasize Combat Hit Words' });
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(toggle);
        expect(useSettingsStore.getState().combatWordEmphasis).toBe(true);
        expect(toggle.getAttribute('aria-checked')).toBe('true');
    });
    it('toggles neutral communication phrases', () => {
        render(<MessageColorSettings />);
        const toggle = screen.getByRole('switch', { name: 'Neutral Communication Phrases' });
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(toggle);
        expect(useSettingsStore.getState().neutralCommText).toBe(true);
        expect(toggle.getAttribute('aria-checked')).toBe('true');
    });
    it('saves independent combat and channel colors and restores a default', () => {
        render(<MessageColorSettings />);
        fireEvent.change(screen.getByLabelText('Outgoing hits color'), { target: { value: '#123456' } });
        fireEvent.change(screen.getByLabelText('Tell color'), { target: { value: '#abcdef' } });
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ hit: '#123456', tell: '#abcdef' });
        fireEvent.click(screen.getByLabelText('Restore default Outgoing hits color'));
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ tell: '#abcdef' });
    });
    it('toggles event line colors, customizes color, and restores default preset', () => {
        render(<MessageColorSettings />);
        const ccToggle = screen.getByRole('switch', { name: 'Toggle CC lines color' });
        expect(ccToggle.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(ccToggle);
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ cc: '#a90aff' });
        expect(ccToggle.getAttribute('aria-checked')).toBe('true');

        fireEvent.change(screen.getByLabelText('CC lines color'), { target: { value: '#ff6600' } });
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ cc: '#ff6600' });

        fireEvent.click(screen.getByLabelText('Restore default CC lines color'));
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ cc: '#a90aff' });

        fireEvent.click(ccToggle);
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({});

        const buffsToggle = screen.getByRole('switch', { name: 'Toggle Buffs lines color' });
        fireEvent.click(buffsToggle);
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ buffs: '#7abfff' });
        fireEvent.click(buffsToggle);
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({});

        const gmHitToggle = screen.getByRole('switch', { name: 'Toggle Groupmate hits color' });
        fireEvent.click(gmHitToggle);
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({ 'groupmate-hit': '#38bdf8' });

        const gmDmgToggle = screen.getByRole('switch', { name: 'Toggle Groupmate damage color' });
        fireEvent.click(gmDmgToggle);
        expect(useSettingsStore.getState().messageColorOverrides).toEqual({
            'groupmate-hit': '#38bdf8',
            'groupmate-damage': '#fb7185',
        });

        const doorToggle = screen.getByRole('switch', { name: 'Toggle Door lines color' });
        fireEvent.click(doorToggle);
        expect(useSettingsStore.getState().messageColorOverrides.door).toBe('#fb923c');
    });
});
