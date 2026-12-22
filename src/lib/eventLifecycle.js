/**
 * Events 2.0 & Unified Competition Lifecycle State Machine
 */

export const EVENT_STATES = {
    DRAFT: 'draft',
    PUBLISHED: 'published',
    REGISTRATION_OPEN: 'registration_open',
    REGISTRATION_CLOSED: 'registration_closed',
    SCHEDULED: 'scheduled',
    LIVE: 'live',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
};

export const COMPETITION_STATES = {
    DRAFT: 'draft',
    SCHEDULED: 'scheduled',
    WAITING: 'waiting',
    COUNTDOWN: 'countdown',
    ACTIVE: 'active',
    PAUSED: 'paused',
    ENDED: 'ended',
    CANCELLED: 'cancelled',
};

export const ENROLLMENT_STATES = {
    PENDING: 'pending',
    PAYMENT_PENDING: 'payment_pending',
    PAID: 'paid',
    CONFIRMED: 'confirmed',
    CANCELLED: 'cancelled',
    REFUNDED: 'refunded',
    REJECTED: 'rejected',
};

/**
 * Valid state transitions for an Event
 */
const VALID_EVENT_TRANSITIONS = {
    [EVENT_STATES.DRAFT]: [EVENT_STATES.PUBLISHED, EVENT_STATES.CANCELLED],
    [EVENT_STATES.PUBLISHED]: [EVENT_STATES.REGISTRATION_OPEN, EVENT_STATES.SCHEDULED, EVENT_STATES.DRAFT, EVENT_STATES.CANCELLED],
    [EVENT_STATES.REGISTRATION_OPEN]: [EVENT_STATES.REGISTRATION_CLOSED, EVENT_STATES.SCHEDULED, EVENT_STATES.CANCELLED],
    [EVENT_STATES.REGISTRATION_CLOSED]: [EVENT_STATES.SCHEDULED, EVENT_STATES.REGISTRATION_OPEN, EVENT_STATES.LIVE, EVENT_STATES.CANCELLED],
    [EVENT_STATES.SCHEDULED]: [EVENT_STATES.LIVE, EVENT_STATES.REGISTRATION_OPEN, EVENT_STATES.REGISTRATION_CLOSED, EVENT_STATES.CANCELLED],
    [EVENT_STATES.LIVE]: [EVENT_STATES.COMPLETED, EVENT_STATES.CANCELLED],
    [EVENT_STATES.COMPLETED]: [], // Terminal state
    [EVENT_STATES.CANCELLED]: [], // Terminal state
};

/**
 * Valid state transitions for a Competition
 */
const VALID_COMPETITION_TRANSITIONS = {
    [COMPETITION_STATES.DRAFT]: [COMPETITION_STATES.SCHEDULED, COMPETITION_STATES.WAITING, COMPETITION_STATES.CANCELLED],
    [COMPETITION_STATES.SCHEDULED]: [COMPETITION_STATES.WAITING, COMPETITION_STATES.COUNTDOWN, COMPETITION_STATES.CANCELLED],
    [COMPETITION_STATES.WAITING]: [COMPETITION_STATES.COUNTDOWN, COMPETITION_STATES.CANCELLED],
    [COMPETITION_STATES.COUNTDOWN]: [COMPETITION_STATES.ACTIVE, COMPETITION_STATES.WAITING, COMPETITION_STATES.CANCELLED],
    [COMPETITION_STATES.ACTIVE]: [COMPETITION_STATES.PAUSED, COMPETITION_STATES.ENDED, COMPETITION_STATES.CANCELLED],
    [COMPETITION_STATES.PAUSED]: [COMPETITION_STATES.ACTIVE, COMPETITION_STATES.ENDED, COMPETITION_STATES.CANCELLED],
    [COMPETITION_STATES.ENDED]: [], // Terminal state
    [COMPETITION_STATES.CANCELLED]: [], // Terminal state
};

/**
 * Validate if an event can transition to targetStatus
 */
export function canTransitionEvent(currentStatus, targetStatus) {
    if (!currentStatus || !targetStatus) return false;
    if (currentStatus === targetStatus) return true;
    const allowed = VALID_EVENT_TRANSITIONS[currentStatus];
    return Array.isArray(allowed) && allowed.includes(targetStatus);
}

/**
 * Validate if a competition can transition to targetStatus
 */
export function canTransitionCompetition(currentStatus, targetStatus) {
    if (!currentStatus || !targetStatus) return false;
    if (currentStatus === targetStatus) return true;
    const allowed = VALID_COMPETITION_TRANSITIONS[currentStatus];
    return Array.isArray(allowed) && allowed.includes(targetStatus);
}

/**
 * Validate Enrollment Eligibility for a student on an Event
 */
export function validateEnrollmentEligibility({ event, student, existingEnrollments = [] }) {
    if (!event) {
        return { eligible: false, reason: 'Event not found.' };
    }

    // 1. Must be published
    if (event.status === EVENT_STATES.DRAFT || (!event.published && event.status !== EVENT_STATES.PUBLISHED && event.status !== EVENT_STATES.REGISTRATION_OPEN)) {
        return { eligible: false, reason: 'This event is currently in draft mode and not published.' };
    }

    // 2. Registration must be open
    if (event.status !== EVENT_STATES.REGISTRATION_OPEN && event.status !== EVENT_STATES.PUBLISHED) {
        if (event.status === EVENT_STATES.REGISTRATION_CLOSED) {
            return { eligible: false, reason: 'Registration is closed for this event.' };
        }
        if (event.status === EVENT_STATES.LIVE || event.status === EVENT_STATES.COMPLETED) {
            return { eligible: false, reason: 'This event has already concluded or is currently live.' };
        }
        if (event.status === EVENT_STATES.CANCELLED) {
            return { eligible: false, reason: 'This event has been cancelled.' };
        }
        return { eligible: false, reason: 'Registration is not currently open for this event.' };
    }

    // 3. Registration deadline check
    if (event.registrationDeadline) {
        const deadlineTime = new Date(event.registrationDeadline).getTime();
        if (Date.now() > deadlineTime) {
            return { eligible: false, reason: 'Registration deadline has passed.' };
        }
    }

    // 4. Capacity check
    if (event.maxParticipants && event.maxParticipants > 0) {
        const currentCount = Number(event.currentParticipants) || 0;
        if (currentCount >= event.maxParticipants) {
            return { eligible: false, reason: 'Event capacity is full.' };
        }
    }

    // 5. Student identity check
    if (!student || (!student.id && !student.studentId)) {
        return { eligible: false, reason: 'Valid student authentication is required.' };
    }

    const studentId = student.id || student.studentId;

    // 6. Duplicate enrollment check
    const isAlreadyEnrolled = existingEnrollments.some(e => {
        const isSameStudent = (e.studentId === studentId || e.studentDocId === student.id);
        const isActiveState = [
            ENROLLMENT_STATES.PENDING,
            ENROLLMENT_STATES.PAYMENT_PENDING,
            ENROLLMENT_STATES.PAID,
            ENROLLMENT_STATES.CONFIRMED,
        ].includes(e.status);
        return isSameStudent && isActiveState;
    });

    if (isAlreadyEnrolled) {
        return { eligible: false, reason: 'Student is already enrolled in this event.' };
    }

    return { eligible: true };
}

/**
 * Determine initial enrollment state based on entry fee
 */
export function getInitialEnrollmentState(entryFee = 0) {
    if (Number(entryFee) > 0) {
        return ENROLLMENT_STATES.PAYMENT_PENDING;
    }
    return ENROLLMENT_STATES.CONFIRMED;
}
