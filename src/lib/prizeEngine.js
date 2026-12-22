/**
 * Advanced Prize Calculator & Authoritative Prize Distribution Engine
 *
 * Implements integer-paise precision arithmetic (1 INR = 100 paise)
 * to prevent floating-point rounding errors and ensure 100% financial reconciliation.
 */

export const PLATFORM_FEE_TYPES = {
    PERCENTAGE: 'percentage',
    FIXED: 'fixed',
};

export const DISTRIBUTION_MODES = {
    SINGLE_WINNER: 'single_winner',
    TOP_3: 'top_3',
    TOP_5: 'top_5',
    TOP_10: 'top_10',
    PERCENTAGE: 'percentage',
    FIXED_AMOUNT: 'fixed_amount',
    CUSTOM_RANK: 'custom_rank',
    EQUAL: 'equal',
};

export const REMAINDER_STRATEGIES = {
    ADD_TO_FIRST: 'add_to_first',
    DISTRIBUTE_EVENLY: 'distribute_evenly',
    KEEP_AS_RESERVE: 'keep_as_reserve',
};

export const FINANCIAL_STATUS = {
    DRAFT: 'draft',
    LOCKED: 'locked',
    FINALIZED: 'finalized',
};

// Standard Presets
export const PRIZE_PRESETS = {
    TOP_3_STANDARD: [
        { rank: 1, percentage: 50 },
        { rank: 2, percentage: 30 },
        { rank: 3, percentage: 20 },
    ],
    TOP_3_AGGRESSIVE: [
        { rank: 1, percentage: 60 },
        { rank: 2, percentage: 25 },
        { rank: 3, percentage: 15 },
    ],
    TOP_3_CHAMPION_HEAVY: [
        { rank: 1, percentage: 70 },
        { rank: 2, percentage: 20 },
        { rank: 3, percentage: 10 },
    ],
    TOP_5_STANDARD: [
        { rank: 1, percentage: 50 },
        { rank: 2, percentage: 25 },
        { rank: 3, percentage: 15 },
        { rank: 4, percentage: 7 },
        { rank: 5, percentage: 3 },
    ],
};

/**
 * Convert Rupees to Integer Paise
 */
export function rupeesToPaise(rupees) {
    if (typeof rupees !== 'number' && typeof rupees !== 'string') return 0;
    const num = Number(rupees) || 0;
    return Math.round(num * 100);
}

/**
 * Convert Integer Paise to Rupees
 */
export function paiseToRupees(paise) {
    if (typeof paise !== 'number') return 0;
    return paise / 100;
}

/**
 * Format paise into display INR currency string
 */
export function formatINR(paise, showCurrency = true) {
    const rupees = paiseToRupees(paise);
    const formatted = new Intl.NumberFormat('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(rupees);
    return showCurrency ? `₹${formatted}` : formatted;
}

/**
 * Calculate Gross Collection, Platform Fee, Deductions, Net Prize Pool and Platform Revenue
 */
export function calculateFinancialPool({
    participantCount = 0,
    entryFee = 0, // in Rupees or Paise depending on isPaise flag
    platformFeeType = PLATFORM_FEE_TYPES.PERCENTAGE,
    platformFeeValue = 0, // e.g. 20 (%) or 500 (INR)
    otherDeductions = 0, // in Rupees
    isPaise = false,
}) {
    const participants = Math.max(0, parseInt(participantCount, 10) || 0);
    const entryFeePaise = isPaise ? entryFee : rupeesToPaise(entryFee);
    const otherDeductionsPaise = isPaise ? otherDeductions : rupeesToPaise(otherDeductions);

    // 1. Gross Collection
    const grossCollectionPaise = participants * entryFeePaise;

    // 2. Platform Fee Calculation
    let platformFeePaise = 0;
    if (platformFeeType === PLATFORM_FEE_TYPES.PERCENTAGE) {
        const pct = Math.max(0, Number(platformFeeValue) || 0);
        platformFeePaise = Math.round((grossCollectionPaise * pct) / 100);
    } else {
        platformFeePaise = isPaise ? platformFeeValue : rupeesToPaise(platformFeeValue);
    }
    platformFeePaise = Math.min(platformFeePaise, grossCollectionPaise);

    // 3. Prize Pool = Gross - Platform Fee - Other Deductions
    const totalDeductionsPaise = platformFeePaise + otherDeductionsPaise;
    const prizePoolPaise = Math.max(0, grossCollectionPaise - totalDeductionsPaise);

    // 4. Platform Revenue = Gross - Prize Pool - Other Deductions
    const platformRevenuePaise = Math.max(0, grossCollectionPaise - prizePoolPaise - otherDeductionsPaise);

    // 5. Total Reconciled check
    const isReconciled = (prizePoolPaise + platformRevenuePaise + otherDeductionsPaise) === grossCollectionPaise;

    return {
        participantCount: participants,
        entryFeePaise,
        entryFeeRupees: paiseToRupees(entryFeePaise),
        grossCollectionPaise,
        grossCollectionRupees: paiseToRupees(grossCollectionPaise),
        platformFeeType,
        platformFeeValue: Number(platformFeeValue) || 0,
        platformFeePaise,
        platformFeeRupees: paiseToRupees(platformFeePaise),
        otherDeductionsPaise,
        otherDeductionsRupees: paiseToRupees(otherDeductionsPaise),
        prizePoolPaise,
        prizePoolRupees: paiseToRupees(prizePoolPaise),
        platformRevenuePaise,
        platformRevenueRupees: paiseToRupees(platformRevenuePaise),
        isReconciled,
    };
}

/**
 * Distribute Prize Pool according to distribution rules and remainder strategy
 */
export function calculatePrizeDistribution({
    prizePoolPaise = 0,
    distributionMode = DISTRIBUTION_MODES.TOP_3,
    customRules = [], // [{ rank: 1, percentage: 50, fixedAmount: 2000 }]
    winnerCount = 3,
    remainderStrategy = REMAINDER_STRATEGIES.ADD_TO_FIRST,
}) {
    if (prizePoolPaise <= 0) {
        return {
            distribution: [],
            totalDistributedPaise: 0,
            totalDistributedRupees: 0,
            remainingPaise: 0,
            isValid: true,
            statusText: 'No prize pool to distribute',
        };
    }

    let distribution = [];
    let totalPct = 0;
    let distributedPaise = 0;

    // 1. Generate Raw Rules according to Mode
    if (distributionMode === DISTRIBUTION_MODES.SINGLE_WINNER) {
        distribution = [{
            rank: 1,
            position: '1st Place',
            percentage: 100,
            amountPaise: prizePoolPaise,
            amountRupees: paiseToRupees(prizePoolPaise),
        }];
        distributedPaise = prizePoolPaise;
        totalPct = 100;
    } else if (distributionMode === DISTRIBUTION_MODES.EQUAL) {
        const count = Math.max(1, parseInt(winnerCount, 10) || 1);
        const basePaisePerWinner = Math.floor(prizePoolPaise / count);
        let remainderPaise = prizePoolPaise - (basePaisePerWinner * count);

        for (let r = 1; r <= count; r++) {
            let winPaise = basePaisePerWinner;
            if (remainderStrategy === REMAINDER_STRATEGIES.ADD_TO_FIRST && r === 1) {
                winPaise += remainderPaise;
                remainderPaise = 0;
            } else if (remainderStrategy === REMAINDER_STRATEGIES.DISTRIBUTE_EVENLY && remainderPaise > 0) {
                winPaise += 1;
                remainderPaise -= 1;
            }

            distribution.push({
                rank: r,
                position: r === 1 ? '1st Place' : r === 2 ? '2nd Place' : r === 3 ? '3rd Place' : `Rank #${r}`,
                percentage: count > 0 ? (100 / count) : 0,
                amountPaise: winPaise,
                amountRupees: paiseToRupees(winPaise),
            });
            distributedPaise += winPaise;
        }
        totalPct = 100;
    } else if (distributionMode === DISTRIBUTION_MODES.FIXED_AMOUNT) {
        // Explicit fixed INR amounts per rank
        customRules.forEach((rule, idx) => {
            const rankNum = rule.rank || (idx + 1);
            const amtPaise = rule.amountPaise !== undefined ? rule.amountPaise : rupeesToPaise(rule.fixedAmount || 0);
            const pct = prizePoolPaise > 0 ? (amtPaise / prizePoolPaise) * 100 : 0;

            distribution.push({
                rank: rankNum,
                position: rankNum === 1 ? '1st Place' : rankNum === 2 ? '2nd Place' : rankNum === 3 ? '3rd Place' : `Rank #${rankNum}`,
                percentage: Math.round(pct * 10) / 10,
                amountPaise: amtPaise,
                amountRupees: paiseToRupees(amtPaise),
            });
            distributedPaise += amtPaise;
            totalPct += pct;
        });
    } else {
        // Percentage-based distribution (TOP_3, TOP_5, TOP_10, PERCENTAGE, CUSTOM_RANK)
        const rules = (customRules && customRules.length > 0)
            ? customRules
            : (distributionMode === DISTRIBUTION_MODES.TOP_5 ? PRIZE_PRESETS.TOP_5_STANDARD : PRIZE_PRESETS.TOP_3_STANDARD);

        rules.forEach((rule, idx) => {
            const rankNum = rule.rank || (idx + 1);
            const pct = Number(rule.percentage) || 0;
            totalPct += pct;

            const baseAmountPaise = Math.floor((prizePoolPaise * pct) / 100);
            distribution.push({
                rank: rankNum,
                position: rankNum === 1 ? '1st Place' : rankNum === 2 ? '2nd Place' : rankNum === 3 ? '3rd Place' : `Rank #${rankNum}`,
                percentage: pct,
                amountPaise: baseAmountPaise,
                amountRupees: paiseToRupees(baseAmountPaise),
            });
            distributedPaise += baseAmountPaise;
        });

        // Remainder adjustment for integer precision
        let remainderPaise = prizePoolPaise - distributedPaise;
        if (Math.round(totalPct) === 100 && remainderPaise > 0 && distribution.length > 0) {
            if (remainderStrategy === REMAINDER_STRATEGIES.ADD_TO_FIRST) {
                distribution[0].amountPaise += remainderPaise;
                distribution[0].amountRupees = paiseToRupees(distribution[0].amountPaise);
                distributedPaise += remainderPaise;
            } else if (remainderStrategy === REMAINDER_STRATEGIES.DISTRIBUTE_EVENLY) {
                let idx = 0;
                while (remainderPaise > 0 && idx < distribution.length) {
                    distribution[idx].amountPaise += 1;
                    distribution[idx].amountRupees = paiseToRupees(distribution[idx].amountPaise);
                    distributedPaise += 1;
                    remainderPaise -= 1;
                    idx = (idx + 1) % distribution.length;
                }
            }
        }
    }

    const remainingPaise = Math.max(0, prizePoolPaise - distributedPaise);
    const roundedTotalPct = Math.round(totalPct * 10) / 10;

    let isValid = true;
    let statusText = '✓ Balanced & Fully Distributed';

    if (distributionMode !== DISTRIBUTION_MODES.FIXED_AMOUNT && roundedTotalPct !== 100) {
        isValid = false;
        if (roundedTotalPct < 100) {
            statusText = `⚠️ ${formatINR(remainingPaise)} (${(100 - roundedTotalPct).toFixed(1)}%) remains undistributed.`;
        } else {
            statusText = `❌ Distribution exceeds prize pool by ${(roundedTotalPct - 100).toFixed(1)}%.`;
        }
    } else if (distributedPaise > prizePoolPaise) {
        isValid = false;
        statusText = `❌ Total distributed (${formatINR(distributedPaise)}) exceeds available prize pool (${formatINR(prizePoolPaise)}).`;
    }

    return {
        distribution,
        totalPercentage: roundedTotalPct,
        totalDistributedPaise: distributedPaise,
        totalDistributedRupees: paiseToRupees(distributedPaise),
        remainingPaise,
        remainingRupees: paiseToRupees(remainingPaise),
        isValid,
        statusText,
    };
}

/**
 * Validate complete Prize Configuration before Saving or Locking
 */
export function validatePrizeConfiguration({
    financialPool,
    distributionResult,
}) {
    if (!financialPool) {
        return { valid: false, error: 'Financial pool data missing.' };
    }
    if (financialPool.participantCount < 1) {
        return { valid: false, error: 'Participant count must be at least 1.' };
    }
    if (financialPool.entryFeePaise < 0) {
        return { valid: false, error: 'Entry fee cannot be negative.' };
    }
    if (financialPool.platformFeePaise < 0) {
        return { valid: false, error: 'Platform fee cannot be negative.' };
    }
    if (financialPool.platformFeePaise > financialPool.grossCollectionPaise) {
        return { valid: false, error: 'Platform fee cannot exceed gross collection.' };
    }
    if (financialPool.prizePoolPaise < 0) {
        return { valid: false, error: 'Prize pool cannot be negative.' };
    }
    if (!distributionResult || !distributionResult.isValid) {
        return { valid: false, error: distributionResult?.statusText || 'Invalid prize distribution.' };
    }
    if (distributionResult.distribution.some(d => d.amountPaise < 0)) {
        return { valid: false, error: 'Prize amounts cannot be negative.' };
    }

    return { valid: true };
}

/**
 * Create an Immutable Authoritative Financial Snapshot for a Competition
 */
export function createFinancialSnapshot({
    competitionId,
    eventId = null,
    instituteId = 'default',
    financialPool,
    distributionResult,
    distributionMode = DISTRIBUTION_MODES.TOP_3,
    remainderStrategy = REMAINDER_STRATEGIES.ADD_TO_FIRST,
    lockedBy = 'admin',
    status = FINANCIAL_STATUS.LOCKED,
}) {
    const snapshotId = `fin_${competitionId || Date.now()}_v1`;

    return {
        id: snapshotId,
        competitionId,
        eventId,
        instituteId,
        currency: 'INR',
        participantBasis: 'paid_confirmed',
        participantCount: financialPool.participantCount,
        entryFeePaise: financialPool.entryFeePaise,
        grossCollectionPaise: financialPool.grossCollectionPaise,
        platformFeeType: financialPool.platformFeeType,
        platformFeeValue: financialPool.platformFeeValue,
        platformFeePaise: financialPool.platformFeePaise,
        otherDeductionsPaise: financialPool.otherDeductionsPaise,
        prizePoolPaise: financialPool.prizePoolPaise,
        platformRevenuePaise: financialPool.platformRevenuePaise,
        distributionMode,
        distributionRules: distributionResult.distribution,
        totalDistributedPaise: distributionResult.totalDistributedPaise,
        remainingPaise: distributionResult.remainingPaise,
        remainderStrategy,
        status,
        lockedAt: new Date().toISOString(),
        lockedBy,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
}

/**
 * Map Final Ranked Tournament Participants to Authorized Prizes
 */
export function allocatePrizesFromSnapshot(rankedParticipants = [], snapshot) {
    if (!snapshot || !snapshot.distributionRules) return [];

    const ruleMap = new Map();
    snapshot.distributionRules.forEach(rule => {
        ruleMap.set(rule.rank, rule.amountPaise);
    });

    return rankedParticipants.map((participant, index) => {
        const rank = participant.rank || (index + 1);
        const prizePaise = ruleMap.get(rank) || 0;
        const prizeRupees = paiseToRupees(prizePaise);

        return {
            ...participant,
            rank,
            prizePaise,
            prize: prizeRupees,
            hasPrize: prizePaise > 0,
        };
    });
}
