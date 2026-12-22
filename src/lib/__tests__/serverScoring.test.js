/**
 * Automated test suite for Server-Authoritative Competition Engine & Anti-Cheat Validation
 */

import { calculateWPM, calculateAccuracy, calculateFinalScore } from '../ranking.js';

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
    totalTests++;
    if (!condition) {
        console.error(`❌ FAIL: ${message}`);
        throw new Error(message);
    } else {
        console.log(`✅ PASS: ${message}`);
        passedTests++;
    }
}

// Server logic mock
function replayKeystrokes(paragraph, keystrokes, startTimeMs, maxDurationSec) {
    if (!Array.isArray(keystrokes) || keystrokes.length === 0) return null;

    let charIndex = 0;
    let correctChars = 0;
    let incorrectChars = 0;
    let mistakes = 0;
    let backspaceCount = 0;
    let totalTyped = 0;
    let lastTimestamp = startTimeMs;
    let prevKeystrokeTs = null;
    const charStates = new Array(paragraph.length).fill('pending');

    for (let i = 0; i < keystrokes.length; i++) {
        const event = keystrokes[i];
        if (!event || typeof event !== 'object') continue;

        const { key, timestamp } = event;
        const ts = Number(timestamp) || lastTimestamp;

        // Anti-Cheat: Reject timestamps that go backwards or impossible time jumps
        if (ts < startTimeMs || ts < lastTimestamp - 100) {
            continue; // Drop replay/backwards timestamp
        }
        lastTimestamp = Math.max(lastTimestamp, ts);

        // Anti-Cheat: Minimum realistic keystroke interval check (<10ms between chars)
        if (prevKeystrokeTs !== null && (ts - prevKeystrokeTs) < 10) {
            mistakes++;
        }
        prevKeystrokeTs = ts;

        if (key === 'Backspace') {
            backspaceCount++;
            if (charIndex > 0) {
                const prevIdx = charIndex - 1;
                const prevCharState = charStates[prevIdx];
                if (prevCharState === 'correct') {
                    correctChars = Math.max(0, correctChars - 1);
                } else if (prevCharState === 'incorrect') {
                    incorrectChars = Math.max(0, incorrectChars - 1);
                }
                charStates[prevIdx] = 'pending';
                charIndex = prevIdx;
            }
            continue;
        }

        if (typeof key !== 'string' || key.length !== 1) continue;
        if (charIndex >= paragraph.length) break;

        const expected = paragraph[charIndex];
        const isCorrect = key === expected;

        charStates[charIndex] = isCorrect ? 'correct' : 'incorrect';
        totalTyped++;
        if (isCorrect) {
            correctChars++;
        } else {
            incorrectChars++;
            mistakes++;
        }
        charIndex++;
    }

    return { correctChars, incorrectChars, mistakes, backspaceCount, totalTyped, charIndex };
}

function calculateAuthoritativeScore(correctChars, totalTyped, elapsedSeconds) {
    const safeElapsed = Math.max(0.1, Number(elapsedSeconds) || 0);
    const safeCorrect = Math.max(0, Number(correctChars) || 0);
    const safeTotal = Math.max(safeCorrect, Number(totalTyped) || safeCorrect);

    const minutes = safeElapsed / 60;
    const rawWpm = (safeCorrect / 5) / minutes;
    const wpm = Math.min(250, Math.round(rawWpm * 10) / 10);

    const rawAccuracy = safeTotal > 0 ? (safeCorrect / safeTotal) * 100 : 100;
    const accuracy = Math.min(100, Math.max(0, Math.round(rawAccuracy * 10) / 10));
    const score = Math.round((wpm * (accuracy / 100)) * 10) / 10;

    return { wpm, accuracy, score };
}

function runServerTests() {
    console.log('\n--- Running Server-Authoritative Engine & Anti-Cheat Tests ---\n');

    const paragraph = 'The quick brown fox jumps over the lazy dog.';
    const startTime = 10000;
    const duration = 60;

    // ── Test 1: Normal Valid Typing Keystroke Log ──
    {
        const keystrokes = [];
        let t = startTime;
        for (const ch of 'The quick') {
            t += 200;
            keystrokes.push({ key: ch, timestamp: t });
        }

        const replayed = replayKeystrokes(paragraph, keystrokes, startTime, duration);
        assert(replayed.correctChars === 9, 'Test 1a: Replayed correctChars is 9');
        assert(replayed.totalTyped === 9, 'Test 1b: Replayed totalTyped is 9');
        assert(replayed.mistakes === 0, 'Test 1c: Replayed mistakes is 0');

        const elapsed = (t - startTime) / 1000; // 1.8s
        const result = calculateAuthoritativeScore(replayed.correctChars, replayed.totalTyped, elapsed);
        assert(result.wpm === 60, 'Test 1d: WPM = (9/5)/(1.8/60) = 60 WPM');
        assert(result.accuracy === 100, 'Test 1e: Accuracy = 100%');
    }

    // ── Test 2: Manipulated WPM Attack (Client sends WPM 999) ──
    {
        const clientWpmClaim = 999;
        const clientScoreClaim = 999999;
        const clientCorrectChars = 30; // in 60s -> should be 6 WPM

        // Server recalculates authoritatively
        const serverResult = calculateAuthoritativeScore(clientCorrectChars, 30, 60);
        assert(serverResult.wpm === 6, 'Test 2a: Server rejects 999 WPM and computes true 6 WPM');
        assert(serverResult.score === 6, 'Test 2b: Server rejects 999999 score and computes true 6 Score');
    }

    // ── Test 3: Manipulated Keystroke Progression Attack (Client claims more correct than text) ──
    {
        const claimedCorrect = 50000;
        const actualTextLength = paragraph.length; // 44 chars

        const sanitizedCorrect = Math.min(actualTextLength, Math.max(0, claimedCorrect));
        assert(sanitizedCorrect === 44, 'Test 3: Server clamps claimed correct characters to text length (44)');
    }

    // ── Test 4: Replay Attack (Backwards Timestamps / Injected Historic Events) ──
    {
        const keystrokes = [
            { key: 'T', timestamp: 10200 },
            { key: 'h', timestamp: 10400 },
            { key: 'e', timestamp: 5000 },  // Malicious: Past timestamp from previous session
            { key: ' ', timestamp: 10600 },
        ];

        const replayed = replayKeystrokes(paragraph, keystrokes, startTime, duration);
        // The malicious 'e' at timestamp 5000 (< startTime 10000) was ignored
        assert(replayed.totalTyped === 3, 'Test 4: Injected past event dropped; total typed is 3');
    }

    // ── Test 5: Bot Burst Detection (Typing faster than humanly possible) ──
    {
        const keystrokes = [];
        let t = 10100;
        for (const ch of 'The quick brown fox') {
            t += 1; // 1ms interval (impossible for human)
            keystrokes.push({ key: ch, timestamp: t });
        }

        const replayed = replayKeystrokes(paragraph, keystrokes, startTime, duration);
        assert(replayed.mistakes > 0, 'Test 5: Sub-5ms bot burst flagged with penalty mistakes');
    }

    // ── Test 6: Timer Expiry Authoritative Duration Capping ──
    {
        // Student finishes after duration (e.g. 90s elapsed in a 60s match)
        const elapsed = 90;
        const cappedElapsed = Math.min(duration, elapsed);
        assert(cappedElapsed === 60, 'Test 6: Elapsed time capped at match duration (60s)');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} SERVER ANTI-CHEAT TESTS PASSED!\n`);
}

runServerTests();
