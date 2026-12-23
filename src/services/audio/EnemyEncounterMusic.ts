/** @file EnemyEncounterMusic.ts — Resumable music for visible enemy players. */

// --- Logic Section ---
export class EnemyEncounterMusic {
    private readonly audio: HTMLAudioElement;
    private fadeTimer: ReturnType<typeof setInterval> | null = null;
    private holdTimer: ReturnType<typeof setTimeout> | null = null;
    private volume = 0;
    private active = false;

    constructor(audio = new Audio('/assets/Sounds/SoundEffects/pvp.mp3'), private readonly onPlayingChange: (playing: boolean) => void = () => {}) {
        this.audio = audio;
        this.audio.loop = true;
        this.audio.volume = 0;
    }

    setVolume(volume: number) {
        this.volume = Math.max(0, Math.min(1, volume));
        if (this.active) this.fadeTo(this.volume);
    }

    setPresence(present: boolean, enabled: boolean) {
        if (this.holdTimer) clearTimeout(this.holdTimer);
        this.holdTimer = null;
        if (!enabled) { this.active = false; this.fadeTo(0); return; }
        if (present) {
            this.active = true;
            if (this.audio.paused) void this.audio.play().then(() => {
                if (this.active && !this.audio.paused) this.onPlayingChange(true);
            }).catch(() => {});
            else this.onPlayingChange(true);
            this.fadeTo(this.volume);
        } else if (this.active) {
            this.holdTimer = setTimeout(() => { this.active = false; this.fadeTo(0); }, 5000);
        }
    }

    private fadeTo(target: number) {
        if (this.fadeTimer) clearInterval(this.fadeTimer);
        const start = this.audio.volume;
        const started = Date.now();
        this.fadeTimer = setInterval(() => {
            const progress = Math.min(1, (Date.now() - started) / 800);
            this.audio.volume = Math.max(0, Math.min(1, start + (target - start) * progress));
            if (progress < 1) return;
            if (this.fadeTimer) clearInterval(this.fadeTimer);
            this.fadeTimer = null;
            if (target === 0 && !this.active) { this.audio.pause(); this.onPlayingChange(false); }
        }, 40);
    }

    dispose() {
        if (this.holdTimer) clearTimeout(this.holdTimer);
        if (this.fadeTimer) clearInterval(this.fadeTimer);
        this.audio.pause();
        this.onPlayingChange(false);
    }
}
