function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

export function goToLocation(loc) {
    return pick([
        `Head to aisle ${loc.aisle}, bay ${loc.bay}, shelf ${loc.shelf}.`,
        `Next stop: aisle ${loc.aisle}, bay ${loc.bay}, shelf ${loc.shelf}.`,
        `Go to aisle ${loc.aisle}, bay ${loc.bay}. It's on shelf ${loc.shelf}.`,
        `Aisle ${loc.aisle}, bay ${loc.bay}, shelf ${loc.shelf} is up next.`,
    ]);
}

export function askCheckDigit() {
    return pick([
        `What's the check digit?`,
        `Read me the check digit on the label.`,
        `Check digit, please.`,
    ]);
}

export function checkDigitCorrect() {
    return pick([
        `Got it.`,
        `Confirmed.`,
        `That's right.`,
    ]);
}

export function checkDigitWrong() {
    return pick([
        `That doesn't match. Try again.`,
        `Wrong check digit. Look at the shelf label and try again.`,
        `That's not right. Read the check digit again.`,
    ]);
}

export function pickItem(item, qty) {
    const unit = qty === 1 ? item.uom : item.uom + 's';
    return pick([
        `Pick ${qty} ${unit} of ${item.description}.`,
        `Grab ${qty} ${item.description}.`,
        `You need ${qty} ${unit} of ${item.description}.`,
    ]);
}

export function askQuantity() {
    return pick([
        `How many did you pick?`,
        `How many?`,
        `Confirm the quantity.`,
    ]);
}

export function quantityConfirmed(remaining) {
    if (remaining === 0) return `All done!`;
    return pick([
        `Good. ${remaining} tasks left.`,
        `Nice. ${remaining} more to go.`,
        `Done. ${remaining} remaining.`,
        `Confirmed. ${remaining} left.`,
    ]);
}

export function allComplete(summary) {
    return `All tasks complete. ${summary.completed} picked, ${summary.short_picks} short, ${summary.skipped} skipped. Great work.`;
}

export function welcome() {
    return `Voice picking ready. Say "start" when you're ready to begin.`;
}

export function shortPickPrompt() {
    return `How many are available?`;
}

export function shortPickConfirmed() {
    return pick([
        `Short pick noted. Moving on.`,
        `Recorded. Let's continue.`,
    ]);
}

export function damagedPrompt() {
    return `Item is damaged. Should I skip this task? Say yes or no.`;
}

export function noSpeechDetected() {
    return pick([
        `I didn't hear anything. Try again.`,
        `Say that again?`,
        `I missed that. Go ahead.`,
    ]);
}

export function helpMessage(state) {
    const commands = {
        READY: `Say "start" to begin picking.`,
        GO_TO_LOCATION: `Say the check digit when you arrive, or say "skip" to skip this task.`,
        CONFIRM_LOCATION: `Read the check digit on the shelf label. Say "repeat" to hear the location again.`,
        PICK_ITEM: `Say the quantity you picked. Say "short" if there aren't enough, or "damaged" if the item is damaged.`,
        CONFIRM_QUANTITY: `Confirm the number you picked. Say "repeat" to hear the item again.`,
    };
    return commands[state] || `Say "repeat" to hear the last instruction again.`;
}
