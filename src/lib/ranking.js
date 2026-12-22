/**
 * Calculate WPM (Words Per Minute) using standard 5-character normalization:
 * WPM = (correctCharacters / 5) / elapsedMinutes
 * @param {number} correctChars - Number of correctly typed characters
 * @param {number} elapsedSeconds - Time elapsed in seconds
 * @returns {number} WPM rounded to 1 decimal
 */
export function calculateWPM(correctChars, elapsedSeconds) {
    if (!correctChars || correctChars <= 0 || !elapsedSeconds || elapsedSeconds <= 0) return 0;
    const minutes = elapsedSeconds / 60;
    const normalizedWords = correctChars / 5;
    return Math.round((normalizedWords / minutes) * 10) / 10;
}

/**
 * Calculate Accuracy percentage:
 * Accuracy = (correctCharacters / totalTypedCharacters) × 100
 * @param {number} correctChars - Number of correctly typed characters
 * @param {number} totalChars - Total characters typed (including mistakes)
 * @returns {number} Accuracy percentage rounded to 1 decimal (0 - 100)
 */
export function calculateAccuracy(correctChars, totalChars) {
    if (!totalChars || totalChars <= 0) return 100;
    const acc = (Number(correctChars) || 0) / Number(totalChars);
    const clamped = Math.min(1, Math.max(0, acc));
    return Math.round(clamped * 1000) / 10;
}

/**
 * Calculate Final Score:
 * Score = WPM × (Accuracy / 100)
 * @param {number} wpm - Words per minute
 * @param {number} accuracy - Accuracy percentage (0-100)
 * @returns {number} Final score rounded to 1 decimal
 */
export function calculateFinalScore(wpm, accuracy) {
    if (!wpm || wpm <= 0) return 0;
    const acc = typeof accuracy === 'number' ? accuracy : 100;
    return Math.round((wpm * (acc / 100)) * 10) / 10;
}

/**
 * Sort participants by ranking rules:
 * 1. Highest Final Score
 * 2. If tie → Higher Accuracy
 * 3. If tie → Lower Mistake Count
 */
export function rankParticipants(participants) {
    return [...participants].sort((a, b) => {
        // 1. Higher final score wins
        if (b.score !== a.score) return b.score - a.score;
        // 2. Higher accuracy wins
        if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
        // 3. Fewer mistakes wins
        return (a.mistakes || 0) - (b.mistakes || 0);
    }).map((p, index) => ({ ...p, rank: index + 1 }));
}

/**
 * Format time from seconds to MM:SS
 */
export function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
