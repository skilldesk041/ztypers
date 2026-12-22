/**
 * Automated test suite for Certificates & Hall of Fame 2.0
 */

import {
    generateCertificateId,
    isValidCertificateId,
    createWinnerRecord,
    sanitizePublicCertificateData,
} from '../certificateEngine.js';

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

function runCertificateTests() {
    console.log('\n--- Running Certificates & Hall of Fame 2.0 Tests ---\n');

    // ── 1. Certificate ID Format & Validation ──
    {
        const id1 = generateCertificateId(2026);
        const id2 = generateCertificateId(2026);

        assert(isValidCertificateId(id1) === true, 'Test 1a: Generated ID passes regex validation');
        assert(isValidCertificateId(id2) === true, 'Test 1b: Second generated ID passes regex validation');
        assert(id1.startsWith('ZT-2026-'), 'Test 1c: ID includes Year prefix');
        assert(id1 !== id2, 'Test 1d: Random IDs are collision-safe and distinct');

        assert(isValidCertificateId('INVALID_ID') === false, 'Test 1e: Malformed ID rejected');
        assert(isValidCertificateId('') === false, 'Test 1f: Empty ID rejected');
        assert(isValidCertificateId(null) === false, 'Test 1g: Null ID rejected');
    }

    // ── 2. Winner Record Creation & Snapshot Integrity ──
    {
        const competition = {
            id: 'comp_100',
            title: 'National Speed Championship',
            difficulty: 'Hard',
            completedAt: '2026-08-20T10:00:00.000Z',
        };
        const participant = {
            id: 'std_alice',
            name: 'Alice Wonder',
            rank: 1,
            wpm: 110,
            accuracy: 99.5,
            score: 109.45,
            prize: 5000,
        };

        const winnerRecord = createWinnerRecord({
            competition,
            participant,
            instituteId: 'inst_1',
            instituteName: 'Apex Typing Academy',
            prize: 5000,
        });

        assert(winnerRecord.studentNameSnapshot === 'Alice Wonder', 'Test 2a: Snapshot records correct student name');
        assert(winnerRecord.rank === 1, 'Test 2b: Rank is 1');
        assert(winnerRecord.wpm === 110, 'Test 2c: WPM is recorded accurately');
        assert(winnerRecord.prize === 5000, 'Test 2d: Prize amount is recorded');
        assert(winnerRecord.paymentStatus === 'pending', 'Test 2e: Prize payment status starts as pending');
        assert(winnerRecord.certificateStatus === 'issued', 'Test 2f: Certificate status is issued');
        assert(isValidCertificateId(winnerRecord.certificateId) === true, 'Test 2g: Unique certificate ID assigned');
    }

    // ── 3. Public Verification Sanitization & Privacy Shield ──
    {
        const rawWinnerDoc = {
            id: 'internal_firestore_id_999',
            certificateId: 'ZT-2026-9B4F8A',
            studentId: 'std_secret_123',
            studentNameSnapshot: 'Bob Builder',
            email: 'bob.builder@secretmail.com', // Private
            phone: '+919999988888',              // Private
            internalNotes: 'Admin verified via live proctoring', // Private
            rank: 2,
            wpm: 88,
            accuracy: 97.2,
            score: 85.54,
            competitionTitle: 'Summer Typing Sprint',
            instituteName: 'Tech Typers',
            certificateStatus: 'issued',
        };

        const publicData = sanitizePublicCertificateData(rawWinnerDoc);

        assert(publicData.isValid === true, 'Test 3a: Valid certificate marked isValid: true');
        assert(publicData.certificateId === 'ZT-2026-9B4F8A', 'Test 3b: Certificate ID is present');
        assert(publicData.studentNameSnapshot === 'Bob Builder', 'Test 3c: Public name is present');
        assert(publicData.wpm === 88, 'Test 3d: Performance stats present');

        // Privacy assertion: Private fields MUST be undefined in public payload
        assert(publicData.email === undefined, 'Test 3e: Email is NOT exposed in public verification');
        assert(publicData.phone === undefined, 'Test 3f: Phone is NOT exposed in public verification');
        assert(publicData.internalNotes === undefined, 'Test 3g: Internal notes are NOT exposed');
        assert(publicData.studentId === undefined, 'Test 3h: Internal student DB ID is NOT exposed');
    }

    // ── 4. Revoked Certificate Handling ──
    {
        const revokedDoc = {
            certificateId: 'ZT-2026-REVOK1',
            studentNameSnapshot: 'Cheater Caught',
            certificateStatus: 'revoked',
        };

        const publicData = sanitizePublicCertificateData(revokedDoc);
        assert(publicData.isValid === false, 'Test 4: Revoked certificate reports isValid: false');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} CERTIFICATE & HALL OF FAME TESTS PASSED!\n`);
}

runCertificateTests();
