/**
 * Automated test suite for Server Timer & Realtime Scalability Manager
 */

import { calculateAuthoritativeTimer, isParticipantStale } from '../serverTimer.js';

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

function runRealtimeTimerTests() {
    console.log('\n--- Running Realtime Server Timer & Scalability Tests ---\n');

    // ── Test 1: Authoritative Timer in progress ──
    {
        const startTime = new Date(Date.now() - 20000).toISOString(); // 20s ago
        const duration = 60; // 60s total

        const timer = calculateAuthoritativeTimer(startTime, duration, Date.now());
        assert(timer.elapsed === 20, 'Test 1a: Elapsed time is 20s');
        assert(timer.timeLeft === 40, 'Test 1b: Remaining time is 40s');
        assert(timer.isExpired === false, 'Test 1c: Match is not expired');
        assert(timer.progressPercent === 33, 'Test 1d: Progress percent is 33%');
    }

    // ── Test 2: Authoritative Timer expired ──
    {
        const startTime = new Date(Date.now() - 75000).toISOString(); // 75s ago
        const duration = 60; // 60s total

        const timer = calculateAuthoritativeTimer(startTime, duration, Date.now());
        assert(timer.timeLeft === 0, 'Test 2a: Remaining time is 0s');
        assert(timer.isExpired === true, 'Test 2b: Match is expired');
        assert(timer.progressPercent === 100, 'Test 2c: Progress is 100%');
    }

    // ── Test 3: Missing or invalid startedAt ──
    {
        const timer = calculateAuthoritativeTimer(null, 90);
        assert(timer.timeLeft === 90, 'Test 3a: Fallback timeLeft is duration (90s)');
        assert(timer.isExpired === false, 'Test 3b: Fallback isExpired is false');
    }

    // ── Test 4: Stale Participant Detection (<15s = active, >15s = stale) ──
    {
        const activeParticipantUpdate = new Date(Date.now() - 4000).toISOString(); // 4s ago
        const staleParticipantUpdate = new Date(Date.now() - 25000).toISOString(); // 25s ago

        assert(isParticipantStale(activeParticipantUpdate) === false, 'Test 4a: 4s update is active (not stale)');
        assert(isParticipantStale(staleParticipantUpdate) === true, 'Test 4b: 25s update is stale/disconnected');
        assert(isParticipantStale(null) === true, 'Test 4c: null update is stale');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} REALTIME & SERVER TIMER TESTS PASSED!\n`);
}

runRealtimeTimerTests();
