/**
 * Server-Authoritative Competition Timer and Lifecycle Engine
 * Ensures admin closing/refreshing browser never halts or resets an ongoing competition.
 */

/**
 * Calculates remaining competition time anchored to server startedAt timestamp
 * @param {string|number|Date} startedAt - ISO string or timestamp of match start
 * @param {number} duration - Match duration in seconds
 * @param {number} [currentTime=Date.now()] - Current epoch time in ms
 * @returns {{ timeLeft: number, elapsed: number, isExpired: boolean, progressPercent: number }}
 */
export function calculateAuthoritativeTimer(startedAt, duration = 60, currentTime = Date.now()) {
    if (!startedAt) {
        return {
            timeLeft: Number(duration) || 60,
            elapsed: 0,
            isExpired: false,
            progressPercent: 0,
        };
    }

    const startedAtMs = new Date(startedAt).getTime();
    if (isNaN(startedAtMs)) {
        return {
            timeLeft: Number(duration) || 60,
            elapsed: 0,
            isExpired: false,
            progressPercent: 0,
        };
    }

    const totalDurationSec = Number(duration) || 60;
    const elapsedMs = Math.max(0, currentTime - startedAtMs);
    const elapsedSec = Math.floor(elapsedMs / 1000);
    const remainingSec = Math.max(0, totalDurationSec - elapsedSec);
    const isExpired = remainingSec <= 0;
    const progressPercent = Math.min(100, Math.round((elapsedSec / totalDurationSec) * 100));

    return {
        timeLeft: remainingSec,
        elapsed: elapsedSec,
        isExpired,
        progressPercent,
    };
}

/**
 * Determines whether a participant's telemetry is stale (>15 seconds since last heartbeat)
 */
export function isParticipantStale(updatedAt, thresholdMs = 15000, currentTime = Date.now()) {
    if (!updatedAt) return true;
    const updatedMs = new Date(updatedAt).getTime();
    if (isNaN(updatedMs)) return true;
    return (currentTime - updatedMs) > thresholdMs;
}
