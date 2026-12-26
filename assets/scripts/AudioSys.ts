/**
 * Tiny WebAudio synthesizer. No audio files are shipped: every gunshot,
 * impact, alarm and sting is generated at runtime so the prototype stays
 * self-contained and licence-clean.
 */
export class AudioSys {
    private ctx: any = null;
    private master: any = null;
    private noiseBuf: any = null;
    private muted = false;
    private lastHitAt = 0;

    public get isMuted(): boolean {
        return this.muted;
    }

    public unlock(): void {
        try {
            if (!this.ctx) {
                const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
                if (!AC) return;
                this.ctx = new AC();
                this.master = this.ctx.createGain();
                this.master.gain.value = this.muted ? 0 : 0.52;
                this.master.connect(this.ctx.destination);
                // one second of white noise shared by all noise voices
                const len = Math.floor(this.ctx.sampleRate * 1.0);
                const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
                const d = buf.getChannelData(0);
                for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
                this.noiseBuf = buf;
            }
            if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        } catch (_e) { /* audio is optional */ }
    }

    public setMuted(muted: boolean): void {
        this.muted = muted;
        if (this.master && this.ctx) {
            this.master.gain.setTargetAtTime(muted ? 0 : 0.52, this.ctx.currentTime, 0.02);
        }
    }

    private tone(type: string, f0: number, f1: number, dur: number, peak: number, delay = 0, curve = 2): void {
        if (!this.ctx || this.muted) return;
        try {
            const t = this.ctx.currentTime + delay;
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(Math.max(20, f0), t);
            o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur * curve);
            o.connect(g);
            g.connect(this.master);
            o.start(t);
            o.stop(t + dur + 0.03);
        } catch (_e) { /* ignore */ }
    }

    private noise(dur: number, peak: number, filterType: string, f0: number, f1: number, q = 0.8, delay = 0): void {
        if (!this.ctx || this.muted || !this.noiseBuf) return;
        try {
            const t = this.ctx.currentTime + delay;
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuf;
            src.loop = true;
            const flt = this.ctx.createBiquadFilter();
            flt.type = filterType;
            flt.Q.value = q;
            flt.frequency.setValueAtTime(Math.max(30, f0), t);
            flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(flt);
            flt.connect(g);
            g.connect(this.master);
            src.start(t);
            src.stop(t + dur + 0.03);
        } catch (_e) { /* ignore */ }
    }

    public shot(overdrive = false): void {
        this.unlock();
        const k = overdrive ? 1.18 : 1.0;
        this.noise(0.055, 0.075 * k, 'bandpass', 1500 * k, 480, 0.7);
        this.tone('triangle', 190 * k, 58, 0.075, 0.075 * k);
    }

    public hit(): void {
        if (!this.ctx) return;
        const now = performance.now();
        if (now - this.lastHitAt < 45) return;
        this.lastHitAt = now;
        this.noise(0.035, 0.032, 'highpass', 2400, 1300, 0.7);
    }

    public kill(big = false): void {
        this.unlock();
        if (big) {
            this.noise(0.75, 0.19, 'lowpass', 1100, 110, 0.6);
            this.tone('sine', 115, 32, 0.7, 0.2);
            this.tone('sawtooth', 74, 28, 0.45, 0.06);
        } else {
            this.noise(0.17, 0.085, 'lowpass', 1000, 190, 0.7);
            this.tone('sine', 132, 48, 0.14, 0.07);
        }
    }

    public coreHit(): void {
        this.unlock();
        this.noise(0.22, 0.11, 'lowpass', 420, 120, 0.8);
        this.tone('square', 104, 86, 0.14, 0.055);
        this.tone('square', 104, 86, 0.14, 0.055, 0.18);
    }

    public portal(): void {
        this.unlock();
        this.tone('sawtooth', 86, 42, 0.42, 0.035);
        this.noise(0.5, 0.028, 'bandpass', 380, 950, 1.6);
    }

    public waveStart(): void {
        this.unlock();
        this.tone('sawtooth', 82, 82, 0.55, 0.055);
        this.tone('sawtooth', 123, 123, 0.55, 0.04, 0.08);
        this.tone('sine', 41, 36, 0.9, 0.13);
        this.noise(0.65, 0.045, 'lowpass', 500, 140, 0.8);
    }

    public overdrive(): void {
        this.unlock();
        this.tone('sawtooth', 160, 920, 0.5, 0.075);
        this.tone('sine', 320, 1280, 0.28, 0.07, 0.32);
        this.noise(0.4, 0.05, 'bandpass', 1200, 4600, 1.2, 0.15);
    }

    public click(): void {
        this.unlock();
        this.tone('triangle', 560, 880, 0.09, 0.075);
    }

    public victory(): void {
        this.unlock();
        const notes = [196, 293.66, 392, 587.33, 783.99];
        notes.forEach((n, i) => this.tone('triangle', n, n, 0.5, 0.09, i * 0.12));
        this.noise(1.0, 0.05, 'bandpass', 900, 3000, 0.8, 0.1);
    }

    public defeat(): void {
        this.unlock();
        const notes: [number, number][] = [[155.56, 0], [123.47, 0.28], [98, 0.58], [73.42, 0.95]];
        notes.forEach(([n, d]) => {
            this.tone('sawtooth', n, n * 0.94, 0.7, 0.065, d);
            this.tone('sine', n * 0.5, n * 0.46, 0.8, 0.11, d);
        });
    }
}
