/**
 * Automated test suite for Payments & Prize Management Lifecycle
 */

import {
    PAYMENT_STATES,
    PRIZE_PAYOUT_STATES,
    canTransitionPayment,
    canTransitionPrize,
    reconcilePaymentsAndEnrollments,
} from '../paymentLifecycle.js';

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

function runPaymentTests() {
    console.log('\n--- Running Payments & Prize Management Lifecycle Tests ---\n');

    // ── 1. Payment State Machine Transitions ──
    {
        assert(canTransitionPayment(PAYMENT_STATES.CREATED, PAYMENT_STATES.PENDING) === true, 'Test 1a: Created -> Pending is valid');
        assert(canTransitionPayment(PAYMENT_STATES.PENDING, PAYMENT_STATES.AUTHORIZED) === true, 'Test 1b: Pending -> Authorized is valid');
        assert(canTransitionPayment(PAYMENT_STATES.AUTHORIZED, PAYMENT_STATES.PAID) === true, 'Test 1c: Authorized -> Paid is valid');
        assert(canTransitionPayment(PAYMENT_STATES.PAID, PAYMENT_STATES.REFUNDED) === true, 'Test 1d: Paid -> Refunded is valid');

        // Invalid transitions
        assert(canTransitionPayment(PAYMENT_STATES.FAILED, PAYMENT_STATES.PAID) === false, 'Test 1e: Failed -> Paid is REJECTED');
        assert(canTransitionPayment(PAYMENT_STATES.CANCELLED, PAYMENT_STATES.AUTHORIZED) === false, 'Test 1f: Cancelled -> Authorized is REJECTED');
    }

    // ── 2. Prize Payout Lifecycle ──
    {
        assert(canTransitionPrize(PRIZE_PAYOUT_STATES.PENDING, PRIZE_PAYOUT_STATES.APPROVED) === true, 'Test 2a: Prize Pending -> Approved is valid');
        assert(canTransitionPrize(PRIZE_PAYOUT_STATES.APPROVED, PRIZE_PAYOUT_STATES.PROCESSING) === true, 'Test 2b: Prize Approved -> Processing is valid');
        assert(canTransitionPrize(PRIZE_PAYOUT_STATES.PROCESSING, PRIZE_PAYOUT_STATES.PAID) === true, 'Test 2c: Prize Processing -> Paid is valid');

        // Invalid prize transitions
        assert(canTransitionPrize(PRIZE_PAYOUT_STATES.PAID, PRIZE_PAYOUT_STATES.APPROVED) === false, 'Test 2d: Prize Paid -> Approved is REJECTED');
        assert(canTransitionPrize(PRIZE_PAYOUT_STATES.CANCELLED, PRIZE_PAYOUT_STATES.PAID) === false, 'Test 2e: Prize Cancelled -> Paid is REJECTED');
    }

    // ── 3. Reconciliation: Clean State ──
    {
        const payments = [
            { id: 'p_1', paymentId: 'pay_123', amount: 199, status: PAYMENT_STATES.PAID },
        ];
        const enrollments = [
            { id: 'e_1', eventId: 'evt_1', studentId: 'std_1', paymentId: 'pay_123', amount: 199, paid: true, status: 'confirmed' },
        ];

        const report = reconcilePaymentsAndEnrollments({ payments, enrollments });
        assert(report.isClean === true, 'Test 3a: Clean financial state reports 0 anomalies');
        assert(report.anomalyCount === 0, 'Test 3b: Anomaly count is 0');
    }

    // ── 4. Reconciliation: Payment Exists but Enrollment Missing ──
    {
        const payments = [
            { id: 'p_2', paymentId: 'pay_999', amount: 299, status: PAYMENT_STATES.PAID },
        ];
        const enrollments = [];

        const report = reconcilePaymentsAndEnrollments({ payments, enrollments });
        assert(report.isClean === false, 'Test 4a: Orphaned payment flagged');
        assert(report.anomalies.some(a => a.type === 'PAYMENT_EXISTS_ENROLLMENT_MISSING'), 'Test 4b: Flagged as PAYMENT_EXISTS_ENROLLMENT_MISSING');
    }

    // ── 5. Reconciliation: Enrollment Confirmed but Payment Missing ──
    {
        const payments = [];
        const enrollments = [
            { id: 'e_3', eventId: 'evt_2', studentId: 'std_2', amount: 199, paid: true, status: 'confirmed', paymentId: 'pay_missing' },
        ];

        const report = reconcilePaymentsAndEnrollments({ payments, enrollments });
        assert(report.isClean === false, 'Test 5a: Missing payment for confirmed enrollment flagged');
        assert(report.anomalies.some(a => a.type === 'ENROLLMENT_EXISTS_PAYMENT_MISSING'), 'Test 5b: Flagged as ENROLLMENT_EXISTS_PAYMENT_MISSING');
    }

    // ── 6. Reconciliation: Duplicate Payment Records ──
    {
        const payments = [
            { id: 'p_10', paymentId: 'pay_dup', amount: 100, status: PAYMENT_STATES.PAID },
            { id: 'p_11', paymentId: 'pay_dup', amount: 100, status: PAYMENT_STATES.PAID },
        ];
        const enrollments = [];

        const report = reconcilePaymentsAndEnrollments({ payments, enrollments });
        assert(report.anomalies.some(a => a.type === 'DUPLICATE_PAYMENT'), 'Test 6: Duplicate payment records flagged');
    }

    // ── 7. Reconciliation: Duplicate Enrollment ──
    {
        const payments = [];
        const enrollments = [
            { id: 'e_20', eventId: 'evt_10', studentId: 'std_dup', status: 'confirmed' },
            { id: 'e_21', eventId: 'evt_10', studentId: 'std_dup', status: 'confirmed' },
        ];

        const report = reconcilePaymentsAndEnrollments({ payments, enrollments });
        assert(report.anomalies.some(a => a.type === 'DUPLICATE_ENROLLMENT'), 'Test 7: Duplicate active enrollment detected');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} PAYMENTS & PRIZE MANAGEMENT TESTS PASSED!\n`);
}

runPaymentTests();
