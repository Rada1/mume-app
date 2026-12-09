/** @file logContainerParent.test.ts - Container listings retain their source on inline selection. */
// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { getLogContainerParent } from './useLogClicks';

afterEach(() => document.body.replaceChildren());

it.each([
    ['In your leather satchel (in inventory): (all)', 'satchel'],
    ['In the wooden chest (here): (all)', 'chest'],
    ['In your pouch (worn on belt): (all)', 'pouch'],
])('identifies the container in %s', (header, parent) => {
    const log = document.createElement('div');
    log.className = 'message-log';
    const heading = document.createElement('div');
    heading.className = 'message';
    Object.defineProperty(heading, 'innerText', { value: header });
    const item = document.createElement('div');
    item.className = 'message';
    const target = document.createElement('button');
    item.append(target);
    log.append(heading, item);
    document.body.append(log);
    expect(getLogContainerParent(target)).toBe(parent);
});
