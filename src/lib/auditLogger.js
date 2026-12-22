/**
 * Audit Logging & Security Center Engine
 */

export const AUDIT_CATEGORIES = {
    AUTH: 'AUTH',
    STUDENT: 'STUDENT',
    COMPETITION: 'COMPETITION',
    RESULT: 'RESULT',
    PAYMENT: 'PAYMENT',
    SECURITY: 'SECURITY',
    SETTINGS: 'SETTINGS',
};

export const AUDIT_SEVERITY = {
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
    CRITICAL: 'CRITICAL',
};

export const AUDIT_ACTIONS = {
    // AUTH
    ADMIN_LOGIN: 'admin_login',
    ADMIN_LOGOUT: 'admin_logout',
    STUDENT_LOGIN: 'student_login',
    STUDENT_LOGOUT: 'student_logout',
    FAILED_LOGIN: 'failed_login',
    FORCED_LOGOUT: 'forced_logout',

    // STUDENT
    STUDENT_CREATED: 'student_created',
    STUDENT_UPDATED: 'student_updated',
    STUDENT_DISABLED: 'student_disabled',
    STUDENT_SUSPENDED: 'student_suspended',
    STUDENT_ENABLED: 'student_enabled',
    STUDENT_DELETED: 'student_deleted',

    // COMPETITION
    COMPETITION_CREATED: 'competition_created',
    COMPETITION_UPDATED: 'competition_updated',
    COMPETITION_STARTED: 'competition_started',
    COMPETITION_PAUSED: 'competition_paused',
    COMPETITION_RESUMED: 'competition_resumed',
    COMPETITION_ENDED: 'competition_ended',
    COMPETITION_CANCELLED: 'competition_cancelled',
    RESULT_PUBLISHED: 'result_published',

    // RESULT
    RESULT_CREATED: 'result_created',
    RESULT_CORRECTED: 'result_corrected',
    WINNER_CHANGED: 'winner_changed',
    DISQUALIFICATION: 'disqualification',
    MANUAL_SCORE_ADJUSTMENT: 'manual_score_adjustment',

    // PAYMENT
    PAYMENT_CREATED: 'payment_created',
    PAYMENT_VERIFIED: 'payment_verified',
    PAYMENT_FAILED: 'payment_failed',
    REFUND_ISSUED: 'refund_issued',
    PRIZE_APPROVED: 'prize_approved',
    PRIZE_PAID: 'prize_paid',

    // SECURITY
    SUSPICIOUS_SESSION: 'suspicious_session',
    ANTI_CHEAT_FLAG: 'anti_cheat_flag',
    UNAUTHORIZED_ACCESS: 'unauthorized_access',
    DUPLICATE_DEVICE: 'duplicate_device',
    ACCOUNT_LOCKED: 'account_locked',

    // SETTINGS
    INSTITUTE_SETTINGS_CHANGED: 'institute_settings_changed',
    PAYMENT_SETTINGS_CHANGED: 'payment_settings_changed',
    COMPETITION_SETTINGS_CHANGED: 'competition_settings_changed',
};

/**
 * Remove any sensitive fields before audit logging (passwords, tokens, credentials)
 */
function sanitizeAuditMetadata(metadata = {}) {
    if (!metadata || typeof metadata !== 'object') return {};
    const sanitized = { ...metadata };
    const forbiddenKeys = ['password', 'pwd', 'hash', 'salt', 'token', 'secret', 'keySecret', 'apiKey', 'pin', 'cvv'];

    for (const key of Object.keys(sanitized)) {
        if (forbiddenKeys.some(f => key.toLowerCase().includes(f))) {
            delete sanitized[key];
        }
    }
    return sanitized;
}

/**
 * Create a validated immutable audit record
 */
export function createAuditRecord({
    actorId = 'system',
    actorName = 'System',
    actorRole = 'system',
    instituteId = 'default',
    action,
    category = AUDIT_CATEGORIES.SECURITY,
    targetType = 'generic',
    targetId = '',
    severity = AUDIT_SEVERITY.LOW,
    metadata = {},
}) {
    if (!action) {
        throw new Error('Audit record action is required.');
    }

    const uniqueId = `audit_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`;

    return {
        id: uniqueId,
        actorId,
        actorName,
        actorRole,
        instituteId,
        action,
        category,
        targetType,
        targetId,
        severity,
        timestamp: new Date().toISOString(),
        metadata: sanitizeAuditMetadata(metadata),
    };
}
