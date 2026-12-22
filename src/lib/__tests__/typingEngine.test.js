/**
 * Comprehensive automated test suite for Z Typers Unified Typing & Scoring Engine
 */

import { createTypingState, processKeystroke, updateTimerState, computeTypingMetrics, calculateWPM, calculateAccuracy, calculateFinalScore } from '../typingEngine.js';

let passedTests = 0;
let totalTests = 0;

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

function runTests() {
    console.log('\n--- Running Unified Typing & Scoring Engine Tests ---\n');

    // ── Test 1: Correct Typing ──
    {
        const text = 'hello';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        for (let i = 0; i < text.length; i++) {
            state = processKeystroke(state, text[i], 1000 + (i + 1) * 200);
        }

        assert(state.correctChars === 5, 'Test 1: Correct characters should be 5');
        assert(state.mistakes === 0, 'Test 1: Mistakes should be 0');
        assert(state.accuracy === 100, 'Test 1: Accuracy should be 100%');
        assert(state.totalTyped === 5, 'Test 1: Total typed should be 5');
    }

    // ── Test 2: Wrong Character ──
    {
        const text = 'cat';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        state = processKeystroke(state, 'c', 1200); // correct
        state = processKeystroke(state, 'x', 1400); // wrong ('a' expected)

        assert(state.correctChars === 1, 'Test 2: Correct chars should be 1');
        assert(state.incorrectChars === 1, 'Test 2: Incorrect chars should be 1');
        assert(state.mistakes === 1, 'Test 2: Mistakes should be 1');
        assert(state.accuracy === 50, 'Test 2: Accuracy should be 50% (1/2)');
        assert(state.charStates[1] === 'incorrect', 'Test 2: Second char state should be incorrect');
    }

    // ── Test 3: Wrong + Backspace + Correction ──
    {
        const text = 'apple';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        state = processKeystroke(state, 'a', 1200); // correct
        state = processKeystroke(state, 'z', 1400); // wrong ('p' expected)
        assert(state.correctChars === 1 && state.mistakes === 1, 'Test 3a: 1 correct, 1 mistake');

        state = processKeystroke(state, 'Backspace', 1600); // backspace
        assert(state.charIndex === 1, 'Test 3b: Index restored to 1');
        assert(state.charStates[1] === 'pending', 'Test 3c: Index 1 reset to pending');
        assert(state.backspaceCount === 1, 'Test 3d: Backspace count should be 1');

        state = processKeystroke(state, 'p', 1800); // correct 'p'
        assert(state.correctChars === 2, 'Test 3e: Correct chars should be 2');
        assert(state.totalTyped === 3, 'Test 3f: Total typed keystrokes should be 3 (a, z, p)');
        assert(state.accuracy === 66.7, 'Test 3g: Accuracy should be (2/3)*100 = 66.7%');
    }

    // ── Test 4: Multiple Backspaces (Unwinding) ──
    {
        const text = 'test';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        state = processKeystroke(state, 't', 1100);
        state = processKeystroke(state, 'e', 1200);
        state = processKeystroke(state, 's', 1300);
        assert(state.correctChars === 3, 'Test 4a: 3 correct chars before backspaces');

        state = processKeystroke(state, 'Backspace', 1400);
        state = processKeystroke(state, 'Backspace', 1500);
        assert(state.charIndex === 1, 'Test 4b: charIndex unwound to 1');
        assert(state.correctChars === 1, 'Test 4c: correctChars properly decremented to 1');
        assert(state.backspaceCount === 2, 'Test 4d: backspaceCount is 2');

        // Backspace beyond 0
        state = processKeystroke(state, 'Backspace', 1600);
        state = processKeystroke(state, 'Backspace', 1700);
        assert(state.charIndex === 0, 'Test 4e: charIndex clamped at 0');
        assert(state.correctChars === 0, 'Test 4f: correctChars clamped at 0');
    }

    // ── Test 5: Spaces Handling ──
    {
        const text = 'quick brown';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        for (const char of 'quick ') {
            state = processKeystroke(state, char, 1500);
        }

        assert(state.charIndex === 6, 'Test 5a: Index should be 6 after space');
        assert(state.charStates[5] === 'correct', 'Test 5b: Space character should be marked correct');
        assert(state.correctChars === 6, 'Test 5c: Correct chars should be 6');
    }

    // ── Test 6: Punctuation & Special Symbols ──
    {
        const text = 'Hello, world! 100% #1';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        for (let i = 0; i < text.length; i++) {
            state = processKeystroke(state, text[i], 1000 + (i + 1) * 100);
        }

        assert(state.correctChars === text.length, 'Test 6: All punctuation, numbers and symbols typed correctly');
        assert(state.accuracy === 100, 'Test 6: Accuracy should be 100%');
    }

    // ── Test 7: Long Word ──
    {
        const text = 'internationalization';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        for (let i = 0; i < text.length; i++) {
            state = processKeystroke(state, text[i], 1000 + (i + 1) * 100);
        }

        assert(state.correctChars === 20, 'Test 7: 20 characters in long word matched');
        assert(state.progress === 100, 'Test 7: Progress is 100%');
    }

    // ── Test 8: Short Word ──
    {
        const text = 'go';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        state = processKeystroke(state, 'g', 1100);
        state = processKeystroke(state, 'o', 1200);

        assert(state.correctChars === 2, 'Test 8: Short word matched 2 chars');
        assert(state.finished === true, 'Test 8: Short word finished upon last character');
    }

    // ── Test 9: Paragraph Completion ──
    {
        const text = 'The fast dog.';
        let state = createTypingState(text, 60);
        state.status = 'active';
        state.startTime = 1000;

        for (let i = 0; i < text.length; i++) {
            state = processKeystroke(state, text[i], 1000 + (i + 1) * 100);
        }

        assert(state.finished === true, 'Test 9a: Session marked finished on paragraph completion');
        assert(state.status === 'finished', 'Test 9b: Status is finished');
        assert(state.progress === 100, 'Test 9c: Progress is 100%');
    }

    // ── Test 10: Timer Expiration ──
    {
        const text = 'Some sample text for timer testing.';
        let state = createTypingState(text, 30); // 30 second timer
        state.status = 'active';
        state.startTime = 10000; // t=10s

        // Type 5 chars at t=15s (15s elapsed, 15s remaining)
        for (const char of 'Some ') {
            state = processKeystroke(state, char, 15000);
        }
        state = updateTimerState(state, 25000); // t=25s (15s elapsed, 15s remaining)
        assert(state.timeLeft === 15, 'Test 10a: 15 seconds remaining at t=25s');
        assert(state.finished === false, 'Test 10b: Not finished yet');

        // Advance past expiration at t=45s (35s elapsed > 30s duration)
        state = updateTimerState(state, 45000);
        assert(state.timeLeft === 0, 'Test 10c: TimeLeft is 0 after duration exceeded');
        assert(state.finished === true, 'Test 10d: Finished is true after duration exceeded');
        assert(state.status === 'finished', 'Test 10e: Status is finished');
    }

    // ── Standard Formulas Verification ──
    {
        // 300 correct chars in 60s (1 min) = 60 WPM
        const wpm = calculateWPM(300, 60);
        assert(wpm === 60, 'Formula Test: 300 correct chars in 60s = 60 WPM');

        // Accuracy: 300 correct out of 320 typed = 93.8%
        const acc = calculateAccuracy(300, 320);
        assert(acc === 93.8, 'Formula Test: 300/320 chars = 93.8% accuracy');

        // Score: 60 WPM * 93.8% = 56.3
        const score = calculateFinalScore(wpm, acc);
        assert(score === 56.3, 'Formula Test: 60 WPM * 93.8% = 56.3 Score');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY!\n`);
}

runTests();
