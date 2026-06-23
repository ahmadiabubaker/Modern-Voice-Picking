const WORD_TO_NUM = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
    thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

export function parseNumber(text) {
    if (!text) return null;
    const cleaned = text.trim().toLowerCase().replace(/[^a-z0-9 -]/g, '');

    const directNum = parseInt(cleaned, 10);
    if (!isNaN(directNum)) return directNum;

    if (WORD_TO_NUM[cleaned] !== undefined) return WORD_TO_NUM[cleaned];

    const parts = cleaned.split(/[\s-]+/);
    if (parts.length === 2) {
        const tens = WORD_TO_NUM[parts[0]];
        const ones = WORD_TO_NUM[parts[1]];
        if (tens !== undefined && ones !== undefined && tens >= 20) {
            return tens + ones;
        }
    }

    for (const word of parts) {
        const num = parseInt(word, 10);
        if (!isNaN(num)) return num;
        if (WORD_TO_NUM[word] !== undefined) return WORD_TO_NUM[word];
    }

    return null;
}

const COMMANDS = {
    start: ['start', 'ready', 'go', 'begin', 'let\'s go', 'okay'],
    repeat: ['repeat', 'say again', 'what', 'again', 'say that again', 'pardon'],
    help: ['help', 'options', 'what can i say'],
    short: ['short', 'shortage', 'not enough', 'short pick'],
    damaged: ['damaged', 'damage', 'broken', 'crushed'],
    skip: ['skip', 'next', 'pass'],
    pause: ['pause', 'break', 'stop', 'wait'],
    yes: ['yes', 'yeah', 'correct', 'right', 'yep', 'affirmative', 'that\'s right'],
    no: ['no', 'nope', 'wrong', 'incorrect', 'negative'],
};

export function parseCommand(text) {
    if (!text) return null;
    const cleaned = text.trim().toLowerCase();

    for (const [command, phrases] of Object.entries(COMMANDS)) {
        for (const phrase of phrases) {
            if (cleaned === phrase || cleaned.includes(phrase)) {
                return command;
            }
        }
    }
    return null;
}

export function parseCheckDigit(text) {
    const num = parseNumber(text);
    if (num === null) return null;
    return String(num).padStart(2, '0');
}
