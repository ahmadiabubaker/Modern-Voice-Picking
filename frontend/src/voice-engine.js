export class VoiceEngine {
    constructor() {
        this.synth = window.speechSynthesis;
        this.recognition = null;
        this.isSpeaking = false;
        this.isListening = false;
        this._initRecognition();
    }

    _initRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            console.warn('Speech recognition not supported');
            return;
        }
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';
    }

    speak(text, rate = 1.05) {
        return new Promise((resolve) => {
            this.synth.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = rate;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;

            const voices = this.synth.getVoices();
            const preferred = voices.find(v => v.name.includes('Google') && v.lang.startsWith('en'))
                || voices.find(v => v.lang.startsWith('en'));
            if (preferred) utterance.voice = preferred;

            utterance.onstart = () => { this.isSpeaking = true; };
            utterance.onend = () => { this.isSpeaking = false; resolve(); };
            utterance.onerror = () => { this.isSpeaking = false; resolve(); };
            this.synth.speak(utterance);
        });
    }

    listen(timeoutMs = 8000) {
        return new Promise((resolve, reject) => {
            if (!this.recognition) {
                reject(new Error('Speech recognition not available'));
                return;
            }

            let settled = false;
            const timer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    this.recognition.stop();
                    reject(new Error('timeout'));
                }
            }, timeoutMs);

            this.recognition.onresult = (event) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                const result = event.results[0][0];
                this.isListening = false;
                resolve({
                    transcript: result.transcript.trim().toLowerCase(),
                    confidence: result.confidence,
                });
            };

            this.recognition.onerror = (event) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.isListening = false;
                if (event.error === 'no-speech') {
                    reject(new Error('no-speech'));
                } else {
                    reject(new Error(event.error));
                }
            };

            this.recognition.onend = () => {
                this.isListening = false;
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(new Error('no-speech'));
                }
            };

            this.isListening = true;
            this.recognition.start();
        });
    }

    cancel() {
        this.synth.cancel();
        if (this.recognition) {
            try { this.recognition.stop(); } catch (e) { /* ignore */ }
        }
        this.isSpeaking = false;
        this.isListening = false;
    }
}
