/**
 * Professional Payment & Prize Management Lifecycle
 */

export const PAYMENT_STATES = {
    CREATED: 'created',
    PENDING: 'pending',
    AUTHORIZED: 'authorized',
    PAID: 'paid',
    FAILED: 'failed',
    CANCELLED: 'cancelled',
    REFUNDED: 'refunded',
    PARTIALLY_REFUNDED: 'partially_refunded',
};

export const PRIZE_PAYOUT_STATES = {
    PENDING: 'pending',
    APPROVED: 'approved',
    PROCESSING: 'processing',
    PAID: 'paid',
    FAILED: 'failed',
    CANCELLED: 'cancelled',
};

/**
 * Valid state transitions for a Payment record
 */
const VALID_PAYMENT_TRANSITIONS = {
    [PAYMENT_STATES.CREATED]: [PAYMENT_STATES.PENDING, PAYMENT_STATES.AUTHORIZED, PAYMENT_STATES.PAID, PAYMENT_STATES.FAILED, PAYMENT_STATES.CANCELLED],
    [PAYMENT_STATES.PENDING]: [PAYMENT_STATES.AUTHORIZED, PAYMENT_STATES.PAID, PAYMENT_STATES.FAILED, PAYMENT_STATES.CANCELLED],
    [PAYMENT_STATES.AUTHORIZED]: [PAYMENT_STATES.PAID, PAYMENT_STATES.FAILED, PAYMENT_STATES.CANCELLED],
    [PAYMENT_STATES.PAID]: [PAYMENT_STATES.REFUNDED, PAYMENT_STATES.PARTIALLY_REFUNDED],
    [PAYMENT_STATES.FAILED]: [],
    [PAYMENT_STATES.CANCELLED]: [],
    [PAYMENT_STATES.REFUNDED]: [],
    [PAYMENT_STATES.PARTIALLY_REFUNDED]: [PAYMENT_STATES.REFUNDED],
};

/**
 * Valid state transitions for a Prize Payout record
 */
const VALID_PRIZE_TRANSITIONS = {
    [PRIZE_PAYOUT_STATES.PENDING]: [PRIZE_PAYOUT_STATES.APPROVED, PRIZE_PAYOUT_STATES.CANCELLED],
    [PRIZE_PAYOUT_STATES.APPROVED]: [PRIZE_PAYOUT_STATES.PROCESSING, PRIZE_PAYOUT_STATES.CANCELLED],
    [PRIZE_PAYOUT_STATES.PROCESSING]: [PRIZE_PAYOUT_STATES.PAID, PRIZE_PAYOUT_STATES.FAILED],
    [PRIZE_PAYOUT_STATES.PAID]: [],
    [PRIZE_PAYOUT_STATES.FAILED]: [PRIZE_PAYOUT_STATES.PROCESSING, PRIZE_PAYOUT_STATES.CANCELLED],
    [PRIZE_PAYOUT_STATES.CANCELLED]: [],
};

/**
 * Check if a payment transition is valid
 */
export function canTransitionPayment(currentStatus, targetStatus) {
    if (!currentStatus || !targetStatus) return false;
    if (currentStatus === targetStatus) return true;
    const allowed = VALID_PAYMENT_TRANSITIONS[currentStatus];
    return Array.isArray(allowed) && allowed.includes(targetStatus);
}

/**
 * Check if a prize transition is valid
 */
export function canTransitionPrize(currentStatus, targetStatus) {
    if (!currentStatus || !targetStatus) return false;
    if (currentStatus === targetStatus) return true;
    const allowed = VALID_PRIZE_TRANSITIONS[currentStatus];
    return Array.isArray(allowed) && allowed.includes(targetStatus);
}

/**
 * Reconciliation Engine: Detect financial anomalies between payments and enrollments
 */
export function reconcilePaymentsAndEnrollments({ payments = [], enrollments = [] }) {
    const anomalies = [];

    const paymentMap = new Map();
    payments.forEach(p => {
        const key = p.paymentId || p.orderId || p.id;
        if (paymentMap.has(key)) {
            anomalies.push({
                type: 'DUPLICATE_PAYMENT',
                severity: 'HIGH',
                identifier: key,
                description: `Multiple payment records detected for key ${key}`,
                payment: p,
            });
        }
        paymentMap.set(key, p);
    });

    const studentEnrollmentMap = new Map();
    enrollments.forEach(e => {
        const studentEventKey = `${e.studentId || e.phone}_${e.eventId}`;
        if (studentEnrollmentMap.has(studentEventKey) && e.status !== 'cancelled' && e.status !== 'rejected') {
            anomalies.push({
                type: 'DUPLICATE_ENROLLMENT',
                severity: 'MEDIUM',
                identifier: studentEventKey,
                description: `Duplicate active enrollment detected for student on event ${e.eventId}`,
                enrollment: e,
            });
        }
        studentEnrollmentMap.set(studentEventKey, e);

        // Check if paid enrollment has matching payment
        if (e.paid || (e.amount && e.amount > 0)) {
            const hasPayment = payments.some(p =>
                (e.paymentId && p.paymentId === e.paymentId) ||
                (e.paymentDocId && p.id === e.paymentDocId) ||
                (p.metadata?.enrollmentId && p.metadata.enrollmentId === e.id)
            );

            if (!hasPayment && e.status === 'confirmed') {
                anomalies.push({
                    type: 'ENROLLMENT_EXISTS_PAYMENT_MISSING',
                    severity: 'HIGH',
                    identifier: e.id,
                    description: `Enrollment ${e.id} is confirmed as paid, but no matching payment record exists.`,
                    enrollment: e,
                });
            }
        }
    });

    // Check payments without enrollments
    payments.forEach(p => {
        if (p.status === PAYMENT_STATES.PAID || p.status === 'success') {
            const hasEnrollment = enrollments.some(e =>
                (p.paymentId && e.paymentId === p.paymentId) ||
                (p.id && e.paymentDocId === p.id) ||
                (p.orderId && e.paymentId === p.orderId)
            );

            if (!hasEnrollment) {
                anomalies.push({
                    type: 'PAYMENT_EXISTS_ENROLLMENT_MISSING',
                    severity: 'CRITICAL',
                    identifier: p.paymentId || p.orderId || p.id,
                    description: `Verified payment ${p.paymentId || p.orderId} of ₹${p.amount} exists, but enrollment record is missing.`,
                    payment: p,
                });
            }
        }
    });

    return {
        anomalyCount: anomalies.length,
        anomalies,
        isClean: anomalies.length === 0,
    };
}
