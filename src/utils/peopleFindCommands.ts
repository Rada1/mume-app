/** @file peopleFindCommands.ts - Commands available for finding online and nearby people. */
import type { CustomButton } from '../types';
import { createButton } from './buttonFactory';

// --- Find actions ---
export const getPeopleFindCommands = (info: CustomButton[], chat: CustomButton[], online: boolean): CustomButton[] => {
    const whois = info.filter(button => /^whois(?:\s|$)/i.test(button.command.trim()));
    if (!online) return whois;
    const tell = chat.find(button => /^tell(?:\s|$)/i.test(button.command.trim()) && !/^tell\s+group\b/i.test(button.command.trim()))
        || createButton({ id: 'people-online-tell', label: 'Tell', command: 'tell %n', setId: 'trait-communication' });
    return [...whois, tell];
};
