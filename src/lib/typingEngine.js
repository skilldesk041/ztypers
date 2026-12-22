/**
 * Centralized Unified Typing & Scoring Engine for Z Typers
 * Single Source of Truth for Practice, Playground, and Competition.
 */

import { calculateWPM, calculateAccuracy, calculateFinalScore, formatTime } from './ranking.js';

export { calculateWPM, calculateAccuracy, calculateFinalScore, formatTime };

/**
 * Initializes a clean typing session state
 */
export function createTypingState(paragraph = '', duration = 60) {
    const chars = paragraph ? paragraph.split('') : [];
    return {
        paragraph,
        duration: Number(duration) || 60,
        status: 'ready', // 'ready' | 'countdown' | 'active' | 'finished'
        charIndex: 0,
        charStates: chars.map(() => 'pending'), // 'pending' | 'correct' | 'incorrect'
        startTime: null,
        studentStartTime: null,
        timeLeft: Number(duration) || 60,
        correctChars: 0,
        incorrectChars: 0,
        totalTyped: 0,
        mistakes: 0,
        backspaceCount: 0,
        wpm: 0,
        accuracy: 100,
        score: 0,
        progress: 0,
        finished: false,
    };
}

/**
 * Calculates current real-time metrics
 */
export function computeTypingMetrics(correctChars, totalTyped, elapsedSeconds, totalChars = 0) {
    const safeElapsed = Math.max(0.1, Number(elapsedSeconds) || 0);
    const wpm = calculateWPM(correctChars, safeElapsed);
    const accuracy = calculateAccuracy(correctChars, totalTyped);
    const score = calculateFinalScore(wpm, accuracy);
    const progress = totalChars > 0 ? Math.min(100, Math.round((correctChars / totalChars) * 100)) : 0;

    return { wpm, accuracy, score, progress };
}

/**
 * Pure state reducer for processing a single keystroke event
 */
export function processKeystroke(state, key, currentTime = Date.now()) {
    // If not active or already finished, do nothing
    if (state.status !== 'active' || state.finished) {
        return state;
    }

    const { paragraph, charIndex, charStates, duration, totalTyped, correctChars, incorrectChars, mistakes, backspaceCount } = state;
    const startTime = state.startTime || currentTime;
    const elapsedSeconds = Math.max(0.1, (currentTime - startTime) / 1000);

    // 1. Ignore non-typing / modifier keys (except Backspace)
    if (key === 'Tab' || key === 'Escape' || key === 'Control' || key === 'Alt' || key === 'Meta' || key === 'Shift' || key === 'CapsLock') {
        return state;
    }

    // 2. Handle Backspace (accurate unwind without corrupting metrics)
    if (key === 'Backspace') {
        const nextBackspaceCount = backspaceCount + 1;
        if (charIndex <= 0) {
            return {
                ...state,
                backspaceCount: nextBackspaceCount,
            };
        }

        const prevIndex = charIndex - 1;
        const previousState = charStates[prevIndex];
        const nextCharStates = [...charStates];
        nextCharStates[prevIndex] = 'pending';

        const nextCorrectChars = previousState === 'correct' ? Math.max(0, correctChars - 1) : correctChars;
        const nextIncorrectChars = previousState === 'incorrect' ? Math.max(0, incorrectChars - 1) : incorrectChars;

        const metrics = computeTypingMetrics(nextCorrectChars, totalTyped, elapsedSeconds, paragraph.length);

        return {
            ...state,
            charIndex: prevIndex,
            charStates: nextCharStates,
            correctChars: nextCorrectChars,
            incorrectChars: nextIncorrectChars,
            backspaceCount: nextBackspaceCount,
            ...metrics,
        };
    }

    // 3. Ignore keys longer than 1 character (e.g. Enter if not in text, arrow keys, etc.)
    if (key.length !== 1) {
        return state;
    }

    // 4. If end of paragraph reached, do not process further characters
    if (charIndex >= paragraph.length) {
        return state;
    }

    // 5. Check character accuracy against expected
    const expectedChar = paragraph[charIndex];
    const isCorrect = key === expectedChar;

    const nextCharStates = [...charStates];
    nextCharStates[charIndex] = isCorrect ? 'correct' : 'incorrect';

    const nextCorrectChars = isCorrect ? correctChars + 1 : correctChars;
    const nextIncorrectChars = isCorrect ? incorrectChars : incorrectChars + 1;
    const nextMistakes = isCorrect ? mistakes : mistakes + 1;
    const nextTotalTyped = totalTyped + 1;
    const nextCharIndex = charIndex + 1;

    const isFinished = nextCharIndex >= paragraph.length;
    const metrics = computeTypingMetrics(nextCorrectChars, nextTotalTyped, elapsedSeconds, paragraph.length);

    return {
        ...state,
        charIndex: nextCharIndex,
        charStates: nextCharStates,
        correctChars: nextCorrectChars,
        incorrectChars: nextIncorrectChars,
        totalTyped: nextTotalTyped,
        mistakes: nextMistakes,
        status: isFinished ? 'finished' : state.status,
        finished: isFinished,
        ...metrics,
    };
}

/**
 * Pure timer updater
 */
export function updateTimerState(state, currentTime = Date.now()) {
    if (state.status !== 'active' || !state.startTime) {
        return state;
    }

    const elapsed = Math.floor((currentTime - state.startTime) / 1000);
    const remaining = Math.max(0, state.duration - elapsed);
    const isFinished = remaining <= 0;

    const elapsedSeconds = Math.max(0.1, (currentTime - state.startTime) / 1000);
    const metrics = computeTypingMetrics(state.correctChars, state.totalTyped, elapsedSeconds, state.paragraph.length);

    return {
        ...state,
        timeLeft: remaining,
        status: isFinished ? 'finished' : state.status,
        finished: isFinished || state.finished,
        ...metrics,
    };
}
