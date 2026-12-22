/**
 * Automated test suite for Audit Logging & Security Center
 */

import {
    AUDIT_CATEGORIES,
    AUDIT_SEVERITY,
    AUDIT_ACTIONS,
    createAuditRecord,
} from '../auditLogger.js';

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

function runAuditTests() {
    console.log('\n--- Running Audit Logging & Security Center Tests ---\n');

    // ── 1. Audit Record Creation & Required Schema ──
    {
        const record = createAuditRecord({
            actorId: 'admin_1',
            actorName: 'Super Admin',
            actorRole: 'admin',
            instituteId: 'inst_100',
            action: AUDIT_ACTIONS.DISQUALIFICATION,
            category: AUDIT_CATEGORIES.COMPETITION,
            targetType: 'participant',
            targetId: 'part_999',
            severity: AUDIT_SEVERITY.HIGH,
            metadata: { reason: 'Bot burst detected' },
        });

        assert(record.id.startsWith('audit_'), 'Test 1a: Audit ID prefix is valid');
        assert(record.actorId === 'admin_1', 'Test 1b: Actor ID is recorded');
        assert(record.instituteId === 'inst_100', 'Test 1c: Institute ID is recorded for tenant isolation');
        assert(record.action === AUDIT_ACTIONS.DISQUALIFICATION, 'Test 1d: Action matches DISQUALIFICATION');
        assert(record.severity === AUDIT_SEVERITY.HIGH, 'Test 1e: Severity is HIGH');
        assert(record.metadata.reason === 'Bot burst detected', 'Test 1f: Metadata is preserved');
        assert(typeof record.timestamp === 'string', 'Test 1g: ISO timestamp is attached');
    }

    // ── 2. Sensitive Data Redaction from Audit Logs ──
    {
        const dirtyMetadata = {
            username: 'student_1',
            password: 'SuperSecretPassword123!', // Forbidden
            token: 'jwt_token_abc_xyz',           // Forbidden
            apiKeySecret: 'rzp_secret_999',       // Forbidden
            cvv: '123',                          // Forbidden
            ipAddress: '192.168.1.1',             // Allowed
            device: 'Windows 11 Chrome',          // Allowed
        };

        const record = createAuditRecord({
            actorId: 'system',
            action: AUDIT_ACTIONS.STUDENT_LOGIN,
            category: AUDIT_CATEGORIES.AUTH,
            metadata: dirtyMetadata,
        });

        assert(record.metadata.username === 'student_1', 'Test 2a: Safe username is kept');
        assert(record.metadata.ipAddress === '192.168.1.1', 'Test 2b: Safe device metadata is kept');
        assert(record.metadata.password === undefined, 'Test 2c: Password is NEVER logged in audit');
        assert(record.metadata.token === undefined, 'Test 2d: Token is NEVER logged in audit');
        assert(record.metadata.apiKeySecret === undefined, 'Test 2e: API key secret is NEVER logged');
        assert(record.metadata.cvv === undefined, 'Test 2f: CVV is NEVER logged');
    }

    // ── 3. Student Security Actions ──
    {
        const disableRecord = createAuditRecord({
            actorId: 'admin_1',
            action: AUDIT_ACTIONS.STUDENT_DISABLED,
            category: AUDIT_CATEGORIES.STUDENT,
            targetType: 'student',
            targetId: 'std_42',
            severity: AUDIT_SEVERITY.MEDIUM,
        });
        assert(disableRecord.action === 'student_disabled', 'Test 3a: Student disabled audit log created');

        const forcedLogout = createAuditRecord({
            actorId: 'admin_1',
            action: AUDIT_ACTIONS.FORCED_LOGOUT,
            category: AUDIT_CATEGORIES.AUTH,
            targetType: 'session',
            targetId: 'sess_10',
            severity: AUDIT_SEVERITY.MEDIUM,
        });
        assert(forcedLogout.action === 'forced_logout', 'Test 3b: Forced logout audit log created');
    }

    // ── 4. Financial & Result Actions ──
    {
        const prizePaid = createAuditRecord({
            actorId: 'admin_finance',
            action: AUDIT_ACTIONS.PRIZE_PAID,
            category: AUDIT_CATEGORIES.PAYMENT,
            targetType: 'winner',
            targetId: 'win_1',
            severity: AUDIT_SEVERITY.LOW,
            metadata: { amount: 2500 },
        });
        assert(prizePaid.action === 'prize_paid', 'Test 4a: Prize paid audit log created');
        assert(prizePaid.metadata.amount === 2500, 'Test 4b: Payout amount recorded');

        const scoreAdjustment = createAuditRecord({
            actorId: 'admin_head',
            action: AUDIT_ACTIONS.MANUAL_SCORE_ADJUSTMENT,
            category: AUDIT_CATEGORIES.RESULT,
            targetType: 'result',
            targetId: 'res_88',
            severity: AUDIT_SEVERITY.CRITICAL,
            metadata: { oldScore: 50, newScore: 65, reason: 'Dispute verified via video review' },
        });
        assert(scoreAdjustment.severity === 'CRITICAL', 'Test 4c: Manual score correction flagged as CRITICAL');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} AUDIT LOGGING & SECURITY TESTS PASSED!\n`);
}

runAuditTests();
