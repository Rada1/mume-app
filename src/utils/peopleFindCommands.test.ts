/** @file peopleFindCommands.test.ts - Online people actions. */
import { expect, it } from 'vitest';
import { createButton } from './buttonFactory';
import { getPeopleFindCommands } from './peopleFindCommands';
import { isMobileCommandTargetless } from './mobileCommandTiles';

// --- Online and nearby actions ---
it('offers a targeted Tell alongside Whois only for online players', () => {
    const whois = createButton({ id: 'whois', label: 'Whois', command: 'whois %n', setId: 'People' });
    const online = getPeopleFindCommands([whois], [], true);
    expect(online.map(button => button.label)).toEqual(['Whois', 'Tell']);
    expect(isMobileCommandTargetless(online[1], 'info')).toBe(false);
    expect(getPeopleFindCommands([whois], [], false)).toEqual([whois]);
});
