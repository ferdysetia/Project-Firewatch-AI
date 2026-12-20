class FireAlarmSiren {
    private audio: HTMLAudioElement | null = null;
    private active = false;
    private unlocked = false;

    private ensureAudio(): HTMLAudioElement | null {
        if (typeof window === 'undefined') {
            return null;
        }

        if (!this.audio) {
            this.audio = new Audio('/audio/fire-alarm-siren.mp3');
            this.audio.loop = true;
            this.audio.preload = 'auto';
            this.audio.volume = 0.9;
        }

        return this.audio;
    }

    prepare(): void {
        const audio = this.ensureAudio();
        if (!audio || this.unlocked) {
            return;
        }

        audio.muted = true;
        void audio
            .play()
            .then(() => {
                if (!this.active) {
                    audio.pause();
                    audio.currentTime = 0;
                }
                audio.muted = false;
                this.unlocked = true;
            })
            .catch(() => {
                audio.muted = false;
            });
    }

    start(): void {
        if (this.active) {
            return;
        }

        const audio = this.ensureAudio();
        if (!audio) {
            return;
        }

        this.active = true;
        audio.muted = false;
        audio.currentTime = 0;
        void audio.play().catch(() => {
            this.active = false;
        });
    }

    stop(): void {
        this.active = false;
        if (this.audio) {
            this.audio.pause();
            this.audio.currentTime = 0;
        }
    }

    isPlaying(): boolean {
        return this.active;
    }
}

export const fireAlarmSiren = new FireAlarmSiren();
