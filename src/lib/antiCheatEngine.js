/**
 * Anti-Cheat 2.0 Engine for Z Typers
 * Centralized heuristic analysis and behavioral event telemetry.
 */

export const SEVERITY_LEVELS = {
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
    CRITICAL: 'CRITICAL',
};

export const FLAG_TYPES = {
    PASTE_ATTEMPT: 'PASTE_ATTEMPT',
    COPY_ATTEMPT: 'COPY_ATTEMPT',
    CUT_ATTEMPT: 'CUT_ATTEMPT',
    CONTEXT_MENU: 'CONTEXT_MENU',
    TAB_SWITCH: 'TAB_SWITCH',
    FOCUS_LOSS: 'FOCUS_LOSS',
    IMPOSSIBLE_INTERVAL: 'IMPOSSIBLE_INTERVAL',
    ROBOTIC_RHYTHM: 'ROBOTIC_RHYTHM',
    SPEED_SPIKE: 'SPEED_SPIKE',
    SUSPICIOUS_SPEED: 'SUSPICIOUS_SPEED',
    REPLAYED_EVENT: 'REPLAYED_EVENT',
    OFFLINE_BURST: 'OFFLINE_BURST',
};

/**
 * Calculates severity level based on risk score (0-100)
 */
export function calculateSeverity(riskScore) {
    if (riskScore >= 75) return SEVERITY_LEVELS.CRITICAL;
    if (riskScore >= 50) return SEVERITY_LEVELS.HIGH;
    if (riskScore >= 25) return SEVERITY_LEVELS.MEDIUM;
    return SEVERITY_LEVELS.LOW;
}

/**
 * Analyzes keystrokes log for cadence anomalies, robotic intervals, and impossible bursts
 */
export function analyzeKeystrokes(keystrokes, rawWpm = 0) {
    const flags = [];
    let addedRisk = 0;

    if (!Array.isArray(keystrokes) || keystrokes.length < 2) {
        return { flags, addedRisk };
    }

    const intervals = [];
    let impossibleIntervalCount = 0;
    let backwardsTimestampCount = 0;

    for (let i = 1; i < keystrokes.length; i++) {
        const delta = keystrokes[i].timestamp - keystrokes[i - 1].timestamp;
        if (delta < 0) {
            backwardsTimestampCount++;
        } else {
            intervals.push(delta);
            if (delta < 15) {
                // Inhuman typing interval (<15ms per character)
                impossibleIntervalCount++;
            }
        }
    }

    if (backwardsTimestampCount > 0) {
        flags.push({
            type: FLAG_TYPES.REPLAYED_EVENT,
            severity: SEVERITY_LEVELS.CRITICAL,
            timestamp: Date.now(),
            details: `Detected ${backwardsTimestampCount} backwards or replayed keystroke timestamps.`,
        });
        addedRisk += 40;
    }

    if (impossibleIntervalCount >= 3) {
        flags.push({
            type: FLAG_TYPES.IMPOSSIBLE_INTERVAL,
            severity: SEVERITY_LEVELS.HIGH,
            timestamp: Date.now(),
            details: `Detected ${impossibleIntervalCount} keystrokes typed with impossible interval (<15ms).`,
        });
        addedRisk += 30;
    }

    // Standard deviation rhythm test for bot-like robotic uniformity
    if (intervals.length >= 15) {
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const variance = intervals.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / intervals.length;
        const stdDev = Math.sqrt(variance);

        // Robotic typing check: humans almost never type with stdDev < 8ms across 15+ keystrokes
        if (stdDev < 8 && avg < 150) {
            flags.push({
                type: FLAG_TYPES.ROBOTIC_RHYTHM,
                severity: SEVERITY_LEVELS.HIGH,
                timestamp: Date.now(),
                details: `Robotic uniform interval detected (StdDev: ${stdDev.toFixed(1)}ms, Avg: ${avg.toFixed(1)}ms).`,
            });
            addedRisk += 25;
        }
    }

    // Human world record typing speed check (>200 WPM)
    if (rawWpm > 200) {
        flags.push({
            type: FLAG_TYPES.SUSPICIOUS_SPEED,
            severity: SEVERITY_LEVELS.HIGH,
            timestamp: Date.now(),
            details: `Typing speed of ${rawWpm} WPM exceeds expected human thresholds.`,
        });
        addedRisk += 25;
    }

    return { flags, addedRisk };
}

/**
 * Client Anti-Cheat Tracker class attached to the typing session
 */
export class AntiCheatTracker {
    constructor(onFlagCallback = null) {
        this.flags = [];
        this.riskScore = 0;
        this.tabSwitches = 0;
        this.focusLossCount = 0;
        this.pasteAttempts = 0;
        this.copyAttempts = 0;
        this.onFlagCallback = onFlagCallback;
        this.cleanupListeners = [];
    }

    addFlag(type, severity, details = '', scoreWeight = 15) {
        const flag = {
            type,
            severity,
            timestamp: Date.now(),
            details,
        };
        this.flags.push(flag);
        this.riskScore = Math.min(100, this.riskScore + scoreWeight);
        if (this.onFlagCallback) {
            this.onFlagCallback(flag, this.getReport());
        }
    }

    /**
     * Attaches browser event listeners for copy/paste/tab switch tracking
     */
    attachListeners(typingElement) {
        // Prevent and track clipboard & context menu events
        const preventAndLog = (type, severity, scoreWeight, details) => (e) => {
            e.preventDefault();
            if (type === FLAG_TYPES.PASTE_ATTEMPT) this.pasteAttempts++;
            if (type === FLAG_TYPES.COPY_ATTEMPT) this.copyAttempts++;
            this.addFlag(type, severity, details, scoreWeight);
            return false;
        };

        if (typingElement) {
            const onPaste = preventAndLog(FLAG_TYPES.PASTE_ATTEMPT, SEVERITY_LEVELS.MEDIUM, 15, 'Paste attempt blocked in typing area');
            const onCopy = preventAndLog(FLAG_TYPES.COPY_ATTEMPT, SEVERITY_LEVELS.LOW, 5, 'Copy attempt in typing area');
            const onCut = preventAndLog(FLAG_TYPES.CUT_ATTEMPT, SEVERITY_LEVELS.LOW, 5, 'Cut attempt in typing area');
            const onContextMenu = preventAndLog(FLAG_TYPES.CONTEXT_MENU, SEVERITY_LEVELS.LOW, 5, 'Context menu opened during typing');

            typingElement.addEventListener('paste', onPaste);
            typingElement.addEventListener('copy', onCopy);
            typingElement.addEventListener('cut', onCut);
            typingElement.addEventListener('contextmenu', onContextMenu);

            this.cleanupListeners.push(() => {
                typingElement.removeEventListener('paste', onPaste);
                typingElement.removeEventListener('copy', onCopy);
                typingElement.removeEventListener('cut', onCut);
                typingElement.removeEventListener('contextmenu', onContextMenu);
            });
        }

        // Visibility / Tab switch listener
        const handleVisibility = () => {
            if (document.hidden) {
                this.tabSwitches++;
                this.addFlag(FLAG_TYPES.TAB_SWITCH, SEVERITY_LEVELS.MEDIUM, `Tab switch / window hidden (count: ${this.tabSwitches})`, 15);
            }
        };

        const handleBlur = () => {
            this.focusLossCount++;
            this.addFlag(FLAG_TYPES.FOCUS_LOSS, SEVERITY_LEVELS.LOW, `Window focus lost (count: ${this.focusLossCount})`, 8);
        };

        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('blur', handleBlur);

        this.cleanupListeners.push(() => {
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('blur', handleBlur);
        });
    }

    /**
     * Finalizes and generates full anti-cheat report
     */
    getReport(keystrokes = [], rawWpm = 0) {
        const { flags: rhythmFlags, addedRisk } = analyzeKeystrokes(keystrokes, rawWpm);
        const allFlags = [...this.flags, ...rhythmFlags];
        const finalScore = Math.min(100, this.riskScore + addedRisk);
        const severity = calculateSeverity(finalScore);

        let status = 'Normal';
        if (finalScore >= 50) status = 'Flagged';
        else if (finalScore >= 25) status = 'Suspicious';

        return {
            antiCheatRiskScore: finalScore,
            antiCheatSeverity: severity,
            antiCheatStatus: status,
            antiCheatFlags: allFlags,
            tabSwitches: this.tabSwitches,
            focusLossCount: this.focusLossCount,
            pasteAttempts: this.pasteAttempts,
            reviewStatus: finalScore >= 50 ? 'pending_review' : 'auto_cleared',
        };
    }

    destroy() {
        this.cleanupListeners.forEach(fn => fn?.());
        this.cleanupListeners = [];
    }
}
