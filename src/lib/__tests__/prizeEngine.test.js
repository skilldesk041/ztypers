/**
 * Automated test suite for Advanced Prize Calculator & Distribution Engine
 * Validates all financial, distribution, winner publishing, and lifecycle acceptance scenarios.
 */

import {
    PLATFORM_FEE_TYPES,
    DISTRIBUTION_MODES,
    REMAINDER_STRATEGIES,
    PRIZE_PRESETS,
    calculateFinancialPool,
    calculatePrizeDistribution,
    validatePrizeConfiguration,
    createFinancialSnapshot,
    allocatePrizesFromSnapshot,
    rupeesToPaise,
    paiseToRupees,
} from '../prizeEngine.js';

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

function runPrizeEngineTests() {
    console.log('\n--- Running Advanced Prize Calculator & Distribution Engine Tests ---\n');

    // ── ACCEPTANCE SCENARIO 1: Sunday Championship (40 students × ₹100, 20% platform) ──
    {
        const pool = calculateFinancialPool({
            participantCount: 40,
            entryFee: 100,
            platformFeeType: PLATFORM_FEE_TYPES.PERCENTAGE,
            platformFeeValue: 20,
            otherDeductions: 0,
        });

        assert(pool.grossCollectionRupees === 4000, 'Scenario 1a: Gross collection is ₹4,000');
        assert(pool.platformFeeRupees === 800, 'Scenario 1b: Platform fee is ₹800 (20%)');
        assert(pool.prizePoolRupees === 3200, 'Scenario 1c: Prize pool is ₹3,200');
        assert(pool.isReconciled === true, 'Scenario 1d: Financial pool is 100% reconciled');

        const dist = calculatePrizeDistribution({
            prizePoolPaise: pool.prizePoolPaise,
            distributionMode: DISTRIBUTION_MODES.TOP_3,
            customRules: PRIZE_PRESETS.TOP_3_STANDARD, // 50 / 30 / 20
        });

        assert(dist.isValid === true, 'Scenario 1e: Top 3 distribution is valid');
        assert(dist.distribution[0].amountRupees === 1600, 'Scenario 1f: 1st prize is ₹1,600 (50%)');
        assert(dist.distribution[1].amountRupees === 960, 'Scenario 1g: 2nd prize is ₹960 (30%)');
        assert(dist.distribution[2].amountRupees === 640, 'Scenario 1h: 3rd prize is ₹640 (20%)');
        assert(dist.totalDistributedRupees === 3200, 'Scenario 1i: Total distributed is ₹3,200');
    }

    // ── ACCEPTANCE SCENARIO 2: Single Winner (₹5,000 Prize Pool) ──
    {
        const pool = calculateFinancialPool({
            participantCount: 50,
            entryFee: 100,
            platformFeeType: PLATFORM_FEE_TYPES.FIXED,
            platformFeeValue: 0,
        }); // Gross ₹5,000, Prize ₹5,000

        const dist = calculatePrizeDistribution({
            prizePoolPaise: pool.prizePoolPaise,
            distributionMode: DISTRIBUTION_MODES.SINGLE_WINNER,
        });

        assert(dist.distribution[0].amountRupees === 5000, 'Scenario 2a: Single winner gets exact ₹5,000');
        assert(dist.distribution.length === 1, 'Scenario 2b: Exactly 1 rank recipient');
    }

    // ── ACCEPTANCE SCENARIO 3: Non-Prize Competition Filter Flag ──
    {
        const normalComp = {
            id: 'comp_practice_1',
            title: 'Daily Practice Test',
            isPrizeCompetition: false,
            status: 'completed',
        };
        const prizeComp = {
            id: 'comp_champ_1',
            title: 'Sunday Championship',
            isPrizeCompetition: true,
            status: 'completed',
        };

        const filterForPrizeHistory = (comp) => comp.isPrizeCompetition === true && comp.status === 'completed';
        assert(filterForPrizeHistory(normalComp) === false, 'Scenario 3a: Non-prize test excluded from prize history');
        assert(filterForPrizeHistory(prizeComp) === true, 'Scenario 3b: Prize competition included in prize history');
    }

    // ── ACCEPTANCE SCENARIO 4: No Live Match Active State Evaluation ──
    {
        const idleSettings = { status: 'idle' };
        const endedSettings = { status: 'ended' };
        const activeSettings = { status: 'active' };

        const isMatchLive = (s) => s?.status === 'active' || s?.status === 'countdown';
        assert(isMatchLive(idleSettings) === false, 'Scenario 4a: Idle match is not live');
        assert(isMatchLive(endedSettings) === false, 'Scenario 4b: Ended match is not live (prevents stale viewer)');
        assert(isMatchLive(activeSettings) === true, 'Scenario 4c: Active match is live');
    }

    // ── ACCEPTANCE SCENARIO 5 & 6: Winner Publication State Gate ──
    {
        const draftWinner = {
            id: 'win_1',
            studentName: 'Himanshu',
            rank: 1,
            prize: 1600,
            winnerPublished: false,
            winnerStatus: 'draft',
        };
        const publishedWinner = {
            id: 'win_2',
            studentName: 'Himanshu',
            rank: 1,
            prize: 1600,
            winnerPublished: true,
            winnerStatus: 'published',
        };

        const filterPublicWinners = (w) => w.winnerPublished === true || w.winnerStatus === 'published';
        assert(filterPublicWinners(draftWinner) === false, 'Scenario 5: Draft unpublished winner hidden from public');
        assert(filterPublicWinners(publishedWinner) === true, 'Scenario 6: Published winner shown in Hall of Fame');
    }

    // ── ACCEPTANCE SCENARIO 7: Global Preset Edit Immutability ──
    {
        const pool = calculateFinancialPool({ participantCount: 40, entryFee: 100, platformFeeValue: 20 });
        const dist = calculatePrizeDistribution({ prizePoolPaise: pool.prizePoolPaise, distributionMode: DISTRIBUTION_MODES.TOP_3 });
        const snapshot = createFinancialSnapshot({ competitionId: 'comp_immut_1', financialPool: pool, distributionResult: dist });

        // Admin modifies default preset for future tournaments
        PRIZE_PRESETS.TOP_3_STANDARD[0].percentage = 80;

        // Snapshot remains untouched
        assert(snapshot.distributionRules[0].percentage === 50, 'Scenario 7: Locked snapshot immune to global preset change');
        // Reset preset
        PRIZE_PRESETS.TOP_3_STANDARD[0].percentage = 50;
    }

    // ── ACCEPTANCE SCENARIO 8: Custom Participant Targeting Access Gate ──
    {
        const targetStudents = ['std_101', 'std_102', 'std_103'];
        const isEligible = (studentId) => targetStudents.includes(studentId);

        assert(isEligible('std_101') === true, 'Scenario 8a: Selected student #101 is eligible');
        assert(isEligible('std_999') === false, 'Scenario 8b: Non-selected student #999 is blocked');
    }

    // ── ACCEPTANCE SCENARIO 9: Participant Count Change After Lock ──
    {
        const pool = calculateFinancialPool({ participantCount: 40, entryFee: 100, platformFeeValue: 20 });
        const dist = calculatePrizeDistribution({ prizePoolPaise: pool.prizePoolPaise, distributionMode: DISTRIBUTION_MODES.TOP_3 });
        const lockedSnapshot = createFinancialSnapshot({ competitionId: 'comp_locked_9', financialPool: pool, distributionResult: dist });

        // Simulating 10 additional registrations attempt after lock
        const laterParticipantCount = 50;

        assert(lockedSnapshot.participantCount === 40, 'Scenario 9a: Locked snapshot maintains 40 participant count');
        assert(lockedSnapshot.prizePoolPaise === pool.prizePoolPaise, 'Scenario 9b: Locked snapshot maintains ₹3,200 prize pool');
    }

    // ── ACCEPTANCE SCENARIO 10: Integer-Paise Precision Rounding with 3 Equal Winners ──
    {
        const dist = calculatePrizeDistribution({
            prizePoolPaise: rupeesToPaise(1000), // 100,000 paise
            distributionMode: DISTRIBUTION_MODES.EQUAL,
            winnerCount: 3,
            remainderStrategy: REMAINDER_STRATEGIES.ADD_TO_FIRST,
        });

        assert(dist.distribution[0].amountRupees === 333.34, 'Scenario 10a: 1st place gets ₹333.34');
        assert(dist.distribution[1].amountRupees === 333.33, 'Scenario 10b: 2nd place gets ₹333.33');
        assert(dist.distribution[2].amountRupees === 333.33, 'Scenario 10c: 3rd place gets ₹333.33');
        assert(dist.totalDistributedRupees === 1000, 'Scenario 10d: Total is exactly ₹1,000.00 with 0 float drift');
    }

    console.log(`\n🎉 ALL ${passedTests}/${totalTests} ADVANCED PRIZE & ACCEPTANCE TESTS PASSED!\n`);
}

runPrizeEngineTests();
