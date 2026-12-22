/**
 * Automated test suite for Events 2.0 & Unified Competition Lifecycle
 */

import {
    EVENT_STATES,
    COMPETITION_STATES,
    ENROLLMENT_STATES,
    canTransitionEvent,
    canTransitionCompetition,
    validateEnrollmentEligibility,
    getInitialEnrollmentState,
} from '../eventLifecycle.js';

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

function runLifecycleTests() {
    console.log('\n--- Running Events 2.0 & Competition Lifecycle Tests ---\n');

    // ── 1. Event State Machine Transitions ──
    {
        // Valid forward flow
        assert(canTransitionEvent(EVENT_STATES.DRAFT, EVENT_STATES.PUBLISHED) === true, 'Test 1a: Draft -> Published is valid');
        assert(canTransitionEvent(EVENT_STATES.PUBLISHED, EVENT_STATES.REGISTRATION_OPEN) === true, 'Test 1b: Published -> Registration Open is valid');
        assert(canTransitionEvent(EVENT_STATES.REGISTRATION_OPEN, EVENT_STATES.REGISTRATION_CLOSED) === true, 'Test 1c: Registration Open -> Registration Closed is valid');
        assert(canTransitionEvent(EVENT_STATES.REGISTRATION_CLOSED, EVENT_STATES.LIVE) === true, 'Test 1d: Registration Closed -> Live is valid');
        assert(canTransitionEvent(EVENT_STATES.LIVE, EVENT_STATES.COMPLETED) === true, 'Test 1e: Live -> Completed is valid');

        // Invalid backward/jumping transitions
        assert(canTransitionEvent(EVENT_STATES.COMPLETED, EVENT_STATES.REGISTRATION_OPEN) === false, 'Test 1f: Completed -> Registration Open is REJECTED');
        assert(canTransitionEvent(EVENT_STATES.CANCELLED, EVENT_STATES.LIVE) === false, 'Test 1g: Cancelled -> Live is REJECTED');
        assert(canTransitionEvent(EVENT_STATES.DRAFT, EVENT_STATES.LIVE) === false, 'Test 1h: Draft -> Live directly is REJECTED');
    }

    // ── 2. Competition State Machine Transitions ──
    {
        // Valid competition cycle
        assert(canTransitionCompetition(COMPETITION_STATES.DRAFT, COMPETITION_STATES.SCHEDULED) === true, 'Test 2a: Comp Draft -> Scheduled is valid');
        assert(canTransitionCompetition(COMPETITION_STATES.SCHEDULED, COMPETITION_STATES.WAITING) === true, 'Test 2b: Comp Scheduled -> Waiting is valid');
        assert(canTransitionCompetition(COMPETITION_STATES.WAITING, COMPETITION_STATES.COUNTDOWN) === true, 'Test 2c: Comp Waiting -> Countdown is valid');
        assert(canTransitionCompetition(COMPETITION_STATES.COUNTDOWN, COMPETITION_STATES.ACTIVE) === true, 'Test 2d: Comp Countdown -> Active is valid');
        assert(canTransitionCompetition(COMPETITION_STATES.ACTIVE, COMPETITION_STATES.ENDED) === true, 'Test 2e: Comp Active -> Ended is valid');

        // Invalid competition transitions
        assert(canTransitionCompetition(COMPETITION_STATES.ENDED, COMPETITION_STATES.ACTIVE) === false, 'Test 2f: Comp Ended -> Active is REJECTED');
        assert(canTransitionCompetition(COMPETITION_STATES.CANCELLED, COMPETITION_STATES.COUNTDOWN) === false, 'Test 2g: Comp Cancelled -> Countdown is REJECTED');
    }

    // ── 3. Enrollment Eligibility: Valid Open Registration ──
    {
        const event = {
            id: 'evt_1',
            status: EVENT_STATES.REGISTRATION_OPEN,
            published: true,
            maxParticipants: 50,
            currentParticipants: 10,
            registrationDeadline: new Date(Date.now() + 86400000).toISOString(),
        };
        const student = { id: 'std_1', name: 'Alice' };

        const result = validateEnrollmentEligibility({ event, student, existingEnrollments: [] });
        assert(result.eligible === true, 'Test 3: Eligible student can enroll in open event');
    }

    // ── 4. Enrollment Eligibility: Duplicate Enrollment Rejection ──
    {
        const event = {
            id: 'evt_1',
            status: EVENT_STATES.REGISTRATION_OPEN,
            published: true,
            maxParticipants: 50,
            currentParticipants: 10,
        };
        const student = { id: 'std_1', name: 'Alice' };
        const existingEnrollments = [
            { eventId: 'evt_1', studentId: 'std_1', status: ENROLLMENT_STATES.CONFIRMED },
        ];

        const result = validateEnrollmentEligibility({ event, student, existingEnrollments });
        assert(result.eligible === false, 'Test 4a: Duplicate active enrollment is rejected');
        assert(result.reason.includes('already enrolled'), 'Test 4b: Rejection reason clarifies duplicate');
    }

    // ── 5. Enrollment Eligibility: Capacity Full Rejection ──
    {
        const event = {
            id: 'evt_1',
            status: EVENT_STATES.REGISTRATION_OPEN,
            published: true,
            maxParticipants: 20,
            currentParticipants: 20,
        };
        const student = { id: 'std_2', name: 'Bob' };

        const result = validateEnrollmentEligibility({ event, student, existingEnrollments: [] });
        assert(result.eligible === false, 'Test 5a: Capacity full is rejected');
        assert(result.reason.includes('capacity is full'), 'Test 5b: Rejection reason confirms capacity');
    }

    // ── 6. Enrollment Eligibility: Deadline Passed Rejection ──
    {
        const event = {
            id: 'evt_1',
            status: EVENT_STATES.REGISTRATION_OPEN,
            published: true,
            registrationDeadline: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
        };
        const student = { id: 'std_3', name: 'Charlie' };

        const result = validateEnrollmentEligibility({ event, student, existingEnrollments: [] });
        assert(result.eligible === false, 'Test 6a: Expired deadline is rejected');
        assert(result.reason.includes('deadline has passed'), 'Test 6b: Reason confirms deadline passed');
    }

    // ── 7. Enrollment Eligibility: Draft / Un-published Rejection ──
    {
        const event = {
            id: 'evt_1',
            status: EVENT_STATES.DRAFT,
            published: false,
        };
        const student = { id: 'std_4', name: 'Dave' };

        const result = validateEnrollmentEligibility({ event, student, existingEnrollments: [] });
        assert(result.eligible === false, 'Test 7: Enrollment in Draft mode is rejected');
    }

    // ── 8. Initial Enrollment State: Paid vs Free ──
    {
        assert(getInitialEnrollmentState(0) === ENROLLMENT_STATES.CONFIRMED, 'Test 8a: Free event -> Confirmed status');
        assert(getInitialEnrollmentState(199) === ENROLLMENT_STATES.PAYMENT_PENDING, 'Test 8b: Paid event (₹199) -> Payment Pending status');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} EVENTS 2.0 & LIFECYCLE TESTS PASSED!\n`);
}

runLifecycleTests();
