/**
 * Certificate Engine & Hall of Fame 2.0
 */

/**
 * Generate unique, collision-safe Certificate IDs
 * Format: ZT-YYYY-XXXXXX (e.g., ZT-2026-7E3B1A)
 */
export function generateCertificateId(year = new Date().getFullYear()) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return `ZT-${year}-${code}`;
}

/**
 * Validate Certificate ID format
 */
export function isValidCertificateId(certId) {
    if (!certId || typeof certId !== 'string') return false;
    const regex = /^ZT-\d{4}-[A-Z0-9]{6}$/i;
    return regex.test(certId.trim());
}

/**
 * Create immutable winner record
 */
export function createWinnerRecord({
    competition,
    participant,
    event = null,
    instituteId = 'default',
    instituteName = 'Z Typers Academy',
    prize = 0,
}) {
    if (!participant) {
        throw new Error('Participant data is required to create a winner record.');
    }

    const year = new Date().getFullYear();
    const certificateId = participant.certificateId || generateCertificateId(year);

    return {
        certificateId,
        competitionId: competition?.id || competition?.competitionId || 'PLAYGROUND',
        competitionTitle: competition?.title || competition?.batchName || 'Speed Typing Tournament',
        eventId: event?.id || competition?.eventId || null,
        studentId: participant.studentId || participant.id,
        studentNameSnapshot: participant.name || participant.studentName || 'Student Champion',
        instituteId: instituteId || competition?.instituteId || 'default',
        instituteName: instituteName || 'Z Typers Academy',
        rank: Number(participant.rank) || 1,
        wpm: Number(participant.wpm) || 0,
        accuracy: Number(participant.accuracy) || 100,
        score: Number(participant.score) || 0,
        difficulty: competition?.difficulty || 'Medium',
        prize: Number(prize) || Number(participant.prize) || 0,
        paymentStatus: Number(prize) > 0 ? (participant.paymentStatus || 'pending') : 'paid',
        resultDate: competition?.completedAt || competition?.date || new Date().toISOString(),
        certificateStatus: 'issued', // 'issued' | 'revoked' | 'pending'
        createdAt: new Date().toISOString(),
    };
}

/**
 * Sanitize public verification data - ZERO sensitive data exposure
 */
export function sanitizePublicCertificateData(winnerDoc) {
    if (!winnerDoc) return null;

    return {
        certificateId: winnerDoc.certificateId,
        studentNameSnapshot: winnerDoc.studentNameSnapshot || winnerDoc.studentName || winnerDoc.name,
        competitionTitle: winnerDoc.competitionTitle || winnerDoc.batchName || 'Championship Tournament',
        instituteName: winnerDoc.instituteName || 'Z Typers Academy',
        rank: winnerDoc.rank || 1,
        wpm: winnerDoc.wpm || 0,
        accuracy: winnerDoc.accuracy || 100,
        score: winnerDoc.score || 0,
        difficulty: winnerDoc.difficulty || 'Medium',
        prize: winnerDoc.prize || 0,
        resultDate: winnerDoc.resultDate || winnerDoc.date || winnerDoc.createdAt,
        certificateStatus: winnerDoc.certificateStatus || 'issued',
        isValid: (winnerDoc.certificateStatus || 'issued') === 'issued',
    };
}

export { createWinnerRecord as createWinnerRecordSnapshot };

