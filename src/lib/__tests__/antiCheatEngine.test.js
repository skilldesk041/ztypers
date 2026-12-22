/**
 * Automated test suite for Anti-Cheat 2.0 Engine
 */

import { AntiCheatTracker, analyzeKeystrokes, calculateSeverity, SEVERITY_LEVELS, FLAG_TYPES } from '../antiCheatEngine.js';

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

function runAntiCheatTests() {
    console.log('\n--- Running Anti-Cheat 2.0 Engine Tests ---\n');

    // ── Test 1: Severity Level Mapping ──
    {
        assert(calculateSeverity(10) === SEVERITY_LEVELS.LOW, 'Test 1a: Score 10 -> LOW severity');
        assert(calculateSeverity(35) === SEVERITY_LEVELS.MEDIUM, 'Test 1b: Score 35 -> MEDIUM severity');
        assert(calculateSeverity(60) === SEVERITY_LEVELS.HIGH, 'Test 1c: Score 60 -> HIGH severity');
        assert(calculateSeverity(85) === SEVERITY_LEVELS.CRITICAL, 'Test 1d: Score 85 -> CRITICAL severity');
    }

    // ── Test 2: Normal Human Keystroke Cadence ──
    {
        const keystrokes = [];
        let t = 1000;
        // Human typing with natural variance (150-250ms per key)
        const deltas = [180, 220, 190, 240, 170, 210, 195, 230, 185, 205, 190, 215, 200, 195, 225, 180];
        for (const dt of deltas) {
            t += dt;
            keystrokes.push({ key: 'a', timestamp: t });
        }

        const { flags, addedRisk } = analyzeKeystrokes(keystrokes, 55);
        assert(flags.length === 0, 'Test 2a: Normal human cadence produces 0 flags');
        assert(addedRisk === 0, 'Test 2b: Normal human cadence addedRisk is 0');
    }

    // ── Test 3: Replayed / Backwards Timestamps ──
    {
        const keystrokes = [
            { key: 'a', timestamp: 1000 },
            { key: 'b', timestamp: 1200 },
            { key: 'c', timestamp: 900 }, // Backwards timestamp
            { key: 'd', timestamp: 1400 },
        ];

        const { flags, addedRisk } = analyzeKeystrokes(keystrokes, 60);
        assert(flags.some(f => f.type === FLAG_TYPES.REPLAYED_EVENT), 'Test 3a: Backwards timestamp flagged as REPLAYED_EVENT');
        assert(addedRisk >= 40, 'Test 3b: Replayed event adds >= 40 risk');
    }

    // ── Test 4: Impossible Keystroke Intervals (<15ms) ──
    {
        const keystrokes = [];
        let t = 1000;
        for (let i = 0; i < 5; i++) {
            t += 5; // 5ms per key
            keystrokes.push({ key: 'x', timestamp: t });
        }

        const { flags } = analyzeKeystrokes(keystrokes, 120);
        assert(flags.some(f => f.type === FLAG_TYPES.IMPOSSIBLE_INTERVAL), 'Test 4: <15ms intervals flagged as IMPOSSIBLE_INTERVAL');
    }

    // ── Test 5: Robotic Uniform Intervals (Bot Pattern) ──
    {
        const keystrokes = [];
        let t = 1000;
        // Exactly 50.0ms between every single key (stdDev = 0)
        for (let i = 0; i < 20; i++) {
            t += 50;
            keystrokes.push({ key: 'x', timestamp: t });
        }

        const { flags } = analyzeKeystrokes(keystrokes, 120);
        assert(flags.some(f => f.type === FLAG_TYPES.ROBOTIC_RHYTHM), 'Test 5: Perfectly uniform typing rhythm flagged as ROBOTIC_RHYTHM');
    }

    // ── Test 6: AntiCheatTracker Behavioral Event Accumulation ──
    {
        const tracker = new AntiCheatTracker();
        tracker.addFlag(FLAG_TYPES.PASTE_ATTEMPT, SEVERITY_LEVELS.MEDIUM, 'Paste attempted', 15);
        tracker.addFlag(FLAG_TYPES.TAB_SWITCH, SEVERITY_LEVELS.MEDIUM, 'Tab switched', 15);
        tracker.addFlag(FLAG_TYPES.TAB_SWITCH, SEVERITY_LEVELS.MEDIUM, 'Tab switched again', 15);
        tracker.addFlag(FLAG_TYPES.TAB_SWITCH, SEVERITY_LEVELS.MEDIUM, 'Tab switched third time', 15);

        const report = tracker.getReport([], 60);
        assert(report.antiCheatRiskScore === 60, 'Test 6a: 4 behavioral events accumulated riskScore = 60');
        assert(report.antiCheatSeverity === SEVERITY_LEVELS.HIGH, 'Test 6b: Risk 60 maps to HIGH severity');
        assert(report.antiCheatStatus === 'Flagged', 'Test 6c: Status is Flagged');
        assert(report.reviewStatus === 'pending_review', 'Test 6d: High risk sets reviewStatus to pending_review');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} ANTI-CHEAT 2.0 TESTS PASSED!\n`);
}

runAntiCheatTests();
