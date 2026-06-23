import { VoiceEngine } from './voice-engine.js';
import { STATES, STATE_COLORS, STATE_LABELS } from './state-machine.js';
import { parseNumber, parseCommand, parseCheckDigit } from './input-parser.js';
import * as prompts from './prompt-templates.js';
import * as api from './api-client.js';

class VoicePickingApp {
    constructor() {
        this.voice = new VoiceEngine();
        this.state = STATES.READY;
        this.currentTask = null;
        this.tasks = [];
        this.checkDigitAttempts = 0;
        this.transcript = [];
        this.running = false;

        this.$state = document.getElementById('current-state');
        this.$stateBar = document.getElementById('state-bar');
        this.$zone = document.getElementById('zone');
        this.$progress = document.getElementById('progress');
        this.$progressFill = document.getElementById('progress-fill');
        this.$location = document.getElementById('location-display');
        this.$item = document.getElementById('item-display');
        this.$instruction = document.getElementById('instruction');
        this.$transcript = document.getElementById('transcript-log');
        this.$micStatus = document.getElementById('mic-status');
        this.$startBtn = document.getElementById('btn-start');
        this.$pauseBtn = document.getElementById('btn-pause');
        this.$helpBtn = document.getElementById('btn-help');
        this.$resetBtn = document.getElementById('btn-reset');

        this.$startBtn.addEventListener('click', () => this.start());
        this.$pauseBtn.addEventListener('click', () => this.togglePause());
        this.$helpBtn.addEventListener('click', () => this.handleHelp());
        this.$resetBtn.addEventListener('click', () => this.reset());
    }

    setState(newState) {
        this.state = newState;
        this.$state.textContent = STATE_LABELS[newState];
        this.$stateBar.style.backgroundColor = STATE_COLORS[newState];
        document.body.style.borderTopColor = STATE_COLORS[newState];
    }

    updateProgress() {
        const done = this.tasks.filter(t => ['completed', 'short', 'skipped'].includes(t.status)).length;
        const total = this.tasks.length;
        this.$progress.textContent = `${done} / ${total}`;
        this.$progressFill.style.width = `${(done / total) * 100}%`;
        this.$progressFill.style.backgroundColor = STATE_COLORS[this.state];
    }

    showLocation(task) {
        if (!task) {
            this.$location.textContent = '';
            this.$zone.textContent = '';
            return;
        }
        const loc = task.location;
        this.$location.innerHTML = `
            <span class="loc-part">AISLE ${loc.aisle}</span>
            <span class="loc-sep">&middot;</span>
            <span class="loc-part">BAY ${loc.bay}</span>
            <span class="loc-sep">&middot;</span>
            <span class="loc-part">SHELF ${loc.shelf}</span>
        `;
        this.$zone.textContent = `Zone: ${loc.zone}`;
    }

    showItem(task) {
        if (!task) {
            this.$item.innerHTML = '';
            return;
        }
        this.$item.innerHTML = `
            <div class="item-desc">${task.item.description}</div>
            <div class="item-meta">${task.item.sku} &middot; Pick: <strong>${task.qty_requested} ${task.item.uom}</strong></div>
            ${task.item.fragile ? '<div class="item-fragile">FRAGILE</div>' : ''}
        `;
    }

    setInstruction(text) {
        this.$instruction.textContent = text;
    }

    addTranscript(who, text) {
        const entry = document.createElement('div');
        entry.className = `transcript-entry transcript-${who}`;
        entry.innerHTML = `<span class="transcript-who">${who === 'system' ? '🔊' : '🎤'}</span> ${text}`;
        this.$transcript.appendChild(entry);
        this.$transcript.scrollTop = this.$transcript.scrollHeight;

        if (this.$transcript.children.length > 50) {
            this.$transcript.removeChild(this.$transcript.firstChild);
        }
    }

    setMicStatus(status) {
        this.$micStatus.className = `mic-status mic-${status}`;
        this.$micStatus.textContent = status === 'listening' ? '● LISTENING' :
            status === 'speaking' ? '● SPEAKING' :
            status === 'processing' ? '● PROCESSING' : '○ IDLE';
    }

    async speakAndLog(text) {
        this.setMicStatus('speaking');
        this.addTranscript('system', text);
        this.setInstruction(text);
        await this.voice.speak(text);
        this.setMicStatus('idle');
    }

    async listenAndLog() {
        this.setMicStatus('listening');
        try {
            const result = await this.voice.listen(8000);
            this.setMicStatus('processing');
            this.addTranscript('picker', result.transcript);
            return result;
        } catch (err) {
            this.setMicStatus('idle');
            throw err;
        }
    }

    async requestMicPermission() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(t => t.stop());
            return true;
        } catch (err) {
            this.setInstruction('Microphone access denied. Please allow mic access and reload.');
            this.addTranscript('system', 'ERROR: Microphone permission denied. Click the lock icon in the address bar to allow mic access, then reload.');
            return false;
        }
    }

    async start() {
        const micAllowed = await this.requestMicPermission();
        if (!micAllowed) return;

        this.$startBtn.style.display = 'none';
        this.running = true;

        this.tasks = await api.getTasks();
        this.updateProgress();

        await this.speakAndLog(prompts.welcome());

        await this.waitForCommand('start');

        const current = await api.getCurrentTask();
        if (current && current.task_id) {
            this.currentTask = current;
            await this.runTaskLoop();
        }
    }

    async waitForCommand(expected) {
        while (this.running) {
            try {
                const result = await this.listenAndLog();
                const cmd = parseCommand(result.transcript);
                if (cmd === expected) return result;
                if (cmd === 'help') {
                    await this.handleHelp();
                    continue;
                }
                await this.speakAndLog(`Say "${expected}" to continue.`);
            } catch (err) {
                if (err.message === 'timeout' || err.message === 'no-speech') {
                    await this.speakAndLog(prompts.noSpeechDetected());
                }
            }
        }
    }

    async runTaskLoop() {
        while (this.currentTask && this.running) {
            await api.startTask(this.currentTask.task_id);

            this.setState(STATES.GO_TO_LOCATION);
            this.showLocation(this.currentTask);
            this.showItem(this.currentTask);
            this.updateProgress();

            await this.speakAndLog(prompts.goToLocation(this.currentTask.location));
            await this.speakAndLog(prompts.askCheckDigit());

            this.setState(STATES.CONFIRM_LOCATION);
            const locationConfirmed = await this.confirmLocation();
            if (!locationConfirmed) continue;

            this.setState(STATES.PICK_ITEM);
            await this.speakAndLog(prompts.pickItem(this.currentTask.item, this.currentTask.qty_requested));
            await this.speakAndLog(prompts.askQuantity());

            this.setState(STATES.CONFIRM_QUANTITY);
            const quantityResult = await this.confirmQuantity();
            if (!quantityResult) continue;

            this.setState(STATES.TASK_COMPLETE);
            const result = await api.confirmTask(this.currentTask.task_id, {
                qty_picked: quantityResult,
            });

            this.tasks = await api.getTasks();
            this.updateProgress();

            const remaining = this.tasks.filter(t => t.status === 'pending' || t.status === 'in_progress').length;

            if (result.next_task) {
                await this.speakAndLog(prompts.quantityConfirmed(remaining));
                this.currentTask = result.next_task;
            } else {
                this.setState(STATES.ALL_COMPLETE);
                const summary = result.summary;
                await this.speakAndLog(prompts.allComplete(summary));
                this.showLocation(null);
                this.showItem(null);
                this.currentTask = null;
                this.running = false;
            }
        }
    }

    async confirmLocation() {
        this.checkDigitAttempts = 0;
        while (this.running && this.checkDigitAttempts < 3) {
            try {
                const result = await this.listenAndLog();
                const cmd = parseCommand(result.transcript);

                if (cmd === 'skip') {
                    await this.handleSkip();
                    return false;
                }
                if (cmd === 'repeat') {
                    await this.speakAndLog(prompts.goToLocation(this.currentTask.location));
                    await this.speakAndLog(prompts.askCheckDigit());
                    continue;
                }
                if (cmd === 'help') {
                    await this.handleHelp();
                    continue;
                }
                if (cmd === 'pause') {
                    await this.handlePause();
                    continue;
                }

                const digit = parseCheckDigit(result.transcript);
                if (digit === null) {
                    await this.speakAndLog(`I need the check digit number. ${prompts.askCheckDigit()}`);
                    continue;
                }

                const resp = await api.confirmTask(this.currentTask.task_id, { check_digit: digit });
                if (resp.valid) {
                    await this.speakAndLog(prompts.checkDigitCorrect());
                    return true;
                } else {
                    this.checkDigitAttempts++;
                    if (this.checkDigitAttempts >= 3) {
                        await this.speakAndLog(`Three wrong attempts. Skipping this location.`);
                        await this.handleSkip();
                        return false;
                    }
                    await this.speakAndLog(prompts.checkDigitWrong());
                }
            } catch (err) {
                if (err.message === 'timeout' || err.message === 'no-speech') {
                    await this.speakAndLog(prompts.noSpeechDetected());
                }
            }
        }
        return false;
    }

    async confirmQuantity() {
        while (this.running) {
            try {
                const result = await this.listenAndLog();
                const cmd = parseCommand(result.transcript);

                if (cmd === 'short') {
                    return await this.handleShortPick();
                }
                if (cmd === 'damaged') {
                    await this.handleDamaged();
                    return null;
                }
                if (cmd === 'repeat') {
                    await this.speakAndLog(prompts.pickItem(this.currentTask.item, this.currentTask.qty_requested));
                    await this.speakAndLog(prompts.askQuantity());
                    continue;
                }
                if (cmd === 'help') {
                    await this.handleHelp();
                    continue;
                }
                if (cmd === 'skip') {
                    await this.handleSkip();
                    return null;
                }
                if (cmd === 'pause') {
                    await this.handlePause();
                    continue;
                }

                const qty = parseNumber(result.transcript);
                if (qty === null) {
                    await this.speakAndLog(`Tell me how many you picked.`);
                    continue;
                }

                if (qty < this.currentTask.qty_requested) {
                    await this.speakAndLog(`You said ${qty}, but ${this.currentTask.qty_requested} were requested. Is that a short pick? Say yes or no.`);
                    const confirm = await this.listenAndLog();
                    const confirmCmd = parseCommand(confirm.transcript);
                    if (confirmCmd === 'yes') {
                        await api.reportException(this.currentTask.task_id, {
                            type: 'short',
                            detail: 'Picker confirmed short',
                            qty_available: qty,
                        });
                        await this.speakAndLog(prompts.shortPickConfirmed());
                        return qty;
                    }
                    await this.speakAndLog(prompts.askQuantity());
                    continue;
                }

                return qty;
            } catch (err) {
                if (err.message === 'timeout' || err.message === 'no-speech') {
                    await this.speakAndLog(prompts.noSpeechDetected());
                }
            }
        }
        return null;
    }

    async handleShortPick() {
        this.setState(STATES.EXCEPTION_SHORT);
        await this.speakAndLog(prompts.shortPickPrompt());

        while (this.running) {
            try {
                const result = await this.listenAndLog();
                const qty = parseNumber(result.transcript);
                if (qty !== null) {
                    await api.reportException(this.currentTask.task_id, {
                        type: 'short',
                        detail: `Only ${qty} available`,
                        qty_available: qty,
                    });
                    await this.speakAndLog(prompts.shortPickConfirmed());
                    return qty;
                }
                await this.speakAndLog(`How many are on the shelf?`);
            } catch (err) {
                if (err.message === 'timeout' || err.message === 'no-speech') {
                    await this.speakAndLog(prompts.noSpeechDetected());
                }
            }
        }
        return null;
    }

    async handleDamaged() {
        this.setState(STATES.EXCEPTION_DAMAGED);
        await this.speakAndLog(prompts.damagedPrompt());

        while (this.running) {
            try {
                const result = await this.listenAndLog();
                const cmd = parseCommand(result.transcript);
                if (cmd === 'yes') {
                    await this.handleSkip('Damaged item');
                    return;
                }
                if (cmd === 'no') {
                    this.setState(STATES.CONFIRM_QUANTITY);
                    await this.speakAndLog(prompts.askQuantity());
                    return;
                }
                await this.speakAndLog(`Say yes to skip, or no to continue picking.`);
            } catch (err) {
                if (err.message === 'timeout' || err.message === 'no-speech') {
                    await this.speakAndLog(prompts.noSpeechDetected());
                }
            }
        }
    }

    async handleSkip(reason = 'Skipped by picker') {
        const result = await api.skipTask(this.currentTask.task_id);
        this.tasks = await api.getTasks();
        this.updateProgress();

        if (result.next_task) {
            this.currentTask = result.next_task;
            await this.speakAndLog(`Task skipped. Moving on.`);
        } else {
            this.setState(STATES.ALL_COMPLETE);
            const summary = await api.getSummary();
            await this.speakAndLog(prompts.allComplete(summary));
            this.currentTask = null;
            this.running = false;
        }
    }

    async handlePause() {
        const prevState = this.state;
        this.setState(STATES.PAUSED);
        await this.speakAndLog(`Paused. Say "ready" when you want to continue.`);
        await this.waitForCommand('start');
        this.setState(prevState);
        await this.speakAndLog(`Resuming.`);
    }

    async handleHelp() {
        const helpText = prompts.helpMessage(this.state);
        await this.speakAndLog(helpText);
    }

    togglePause() {
        if (this.state !== STATES.PAUSED) {
            this.handlePause();
        }
    }

    async reset() {
        this.voice.cancel();
        this.running = false;
        await api.resetSession();
        this.currentTask = null;
        this.tasks = [];
        this.transcript = [];
        this.$transcript.innerHTML = '';
        this.$location.textContent = 'Press START to begin';
        this.$item.innerHTML = '';
        this.$instruction.textContent = '';
        this.$progress.textContent = '0 / 0';
        this.$progressFill.style.width = '0%';
        this.$startBtn.style.display = '';
        this.setState(STATES.READY);
        this.setMicStatus('idle');
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.app = new VoicePickingApp();
});
