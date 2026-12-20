/** @file accountCaptureQueue.ts — Serialize account-menu reports through their Account> boundaries. */
import type { AccountState } from '../../types';
import type { Dispatch, SetStateAction } from 'react';

type CaptureKind = 'info' | 'practice' | 'time' | 'link' | 'lag';
type SetAccount = Dispatch<SetStateAction<AccountState>>;
type SendCommand = (command: string, silent?: boolean) => void;
type Request = { kind: CaptureKind; name?: string; setAccount: SetAccount; send: SendCommand; lines: string[] };

// --- Account report queue ---
class AccountCaptureQueue {
    private active: Request | null = null;
    private pending: Request | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;

    request(kind: CaptureKind, name: string | undefined, setAccount: SetAccount, send: SendCommand) {
        const request: Request = { kind, name, setAccount, send, lines: [] };
        if (this.active) { this.pending = request; return; }
        this.start(request);
    }

    private start(request: Request) {
        this.active = request;
        this.timer = setTimeout(() => {
            const message = ['Still waiting for the server response. Check the connection or return to the account prompt.'];
            this.publish(request, message);
            if (this.pending) this.publish(this.pending, message);
        }, 20000);
        request.send(request.name ? `${request.kind} ${request.name}` : request.kind, true);
    }

    private publish(request: Request, lines: string[]) {
        request.setAccount(previous => {
            if (request.name && (previous.selectedCharacter?.name.toLowerCase() !== request.name.toLowerCase()
                || previous.charSelectTab !== request.kind)) return previous;
            const key = request.kind === 'info' ? 'charInfoLines' : request.kind === 'practice' ? 'charPracticeLines' : `${request.kind}Lines`;
            return { ...previous, [key]: lines.length ? lines : ['No information was returned.'] };
        });
    }

    consume(line: string, sendRaw: (command: string) => void): boolean {
        const request = this.active;
        if (!request) return false;
        const text = line.replace(/\x1b\[[0-9;]*m/g, '').trim();
        if (/^(?:.*\s)?Account>$/i.test(text)) {
            if (this.timer) clearTimeout(this.timer);
            this.timer = null;
            this.active = null;
            this.publish(request, request.lines);
            const next = this.pending;
            this.pending = null;
            if (next) this.start(next);
            return false;
        }
        if (/Return:\s*continue|\*\*\*\s*\[Hit Return|\(\d+%\).*continue/i.test(text)) {
            queueMicrotask(() => sendRaw(''));
        } else if (text) request.lines.push(line);
        return true;
    }

    reset() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.active = null;
        this.pending = null;
    }
}

export const accountCaptureQueue = new AccountCaptureQueue();
