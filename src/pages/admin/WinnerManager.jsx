import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, doc, getDoc, setDoc, addDoc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { allocatePrizesFromSnapshot, formatINR, paiseToRupees } from '../../lib/prizeEngine';
import { createAuditRecord, AUDIT_CATEGORIES, AUDIT_ACTIONS, AUDIT_SEVERITY } from '../../lib/auditLogger';
import { generateCertificateId, createWinnerRecord } from '../../lib/certificateEngine';
import {
    FiAward, FiCheck, FiX, FiShield, FiAlertTriangle, FiDollarSign,
    FiEye, FiEyeOff, FiPrinter, FiArrowLeft, FiFilter, FiSearch, FiLock
} from 'react-icons/fi';

export default function WinnerManager() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const instituteId = userData?.instituteId || 'default';

    const [competitions, setCompetitions] = useState([]);
    const [selectedCompId, setSelectedCompId] = useState('');
    const [selectedComp, setSelectedComp] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [winners, setWinners] = useState([]);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [payoutDate, setPayoutDate] = useState('');
    const [msg, setMsg] = useState({ type: '', text: '' });

    // 1. Subscribe to Competitions
    useEffect(() => {
        const q = instituteId
            ? query(collection(db, 'competitions'), where('instituteId', '==', instituteId))
            : collection(db, 'competitions');

        const unsub = onSnapshot(q, snap => {
            const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
            setCompetitions(list);
            if (list.length > 0 && !selectedCompId) {
                setSelectedCompId(list[0].id);
            }
            setLoading(false);
        });
        return () => unsub();
    }, [instituteId]);

    // 2. Load Selected Competition, Participants & Winner Records
    useEffect(() => {
        if (!selectedCompId) return;
        const comp = competitions.find(c => c.id === selectedCompId);
        if (!comp) return;
        setSelectedComp(comp);
        setPayoutDate(comp.payoutDate || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));

        const loadCompData = async () => {
            try {
                // Fetch participants
                const partSnap = await getDocs(collection(db, 'competitions', selectedCompId, 'participants'));
                const rawParts = partSnap.docs.map(d => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (b.score || 0) - (a.score || 0))
                    .map((p, i) => ({ ...p, rank: i + 1 }));

                // Allocate prizes from locked snapshot if present
                const allocated = comp.financialSnapshot
                    ? allocatePrizesFromSnapshot(rawParts, comp.financialSnapshot)
                    : rawParts;
                setParticipants(allocated);

                // Fetch existing winner records for this competition
                const winQ = query(collection(db, 'winners'), where('competitionId', '==', selectedCompId));
                const winSnap = await getDocs(winQ);
                setWinners(winSnap.docs.map(d => ({ id: d.id, ...d.data() })));
            } catch (err) {
                console.error('Error loading comp data:', err);
            }
        };

        loadCompData();
    }, [selectedCompId, competitions]);

    // Check if winners are published for this competition
    const isPublished = selectedComp?.winnerPublished === true;

    // Approve / Select Official Winner
    const handleSelectWinner = async (participant) => {
        if (isPublished) {
            setMsg({ type: 'error', text: 'Winners are already published. Unpublish first to make modifications.' });
            return;
        }

        const calculatedRank = participant.rank;
        const prizeAmount = participant.prize || 0;

        setProcessing(true);
        try {
            const certId = generateCertificateId();
            const winnerDoc = {
                competitionId: selectedCompId,
                competitionTitle: selectedComp?.title || 'Tournament',
                studentId: participant.studentId || participant.id,
                studentNameSnapshot: participant.name,
                name: participant.name,
                rank: calculatedRank,
                wpm: participant.wpm || 0,
                accuracy: participant.accuracy || 0,
                score: participant.score || 0,
                mistakes: participant.mistakes || 0,
                prize: prizeAmount,
                paymentStatus: 'pending',
                certificateId: certId,
                certificateStatus: 'issued',
                winnerStatus: 'selected',
                winnerPublished: false,
                instituteId,
                resultDate: new Date().toISOString(),
                createdAt: new Date().toISOString(),
            };

            await addDoc(collection(db, 'winners'), winnerDoc);

            // Audit record
            const auditLog = createAuditRecord({
                actorId: userData?.uid || 'admin',
                actorName: userData?.name || 'Administrator',
                actorRole: 'admin',
                instituteId,
                action: AUDIT_ACTIONS.WINNER_CHANGED,
                category: AUDIT_CATEGORIES.RESULT,
                targetType: 'winner',
                targetId: participant.id,
                severity: AUDIT_SEVERITY.HIGH,
                metadata: {
                    competitionId: selectedCompId,
                    studentName: participant.name,
                    rank: calculatedRank,
                    prize: prizeAmount,
                },
            });
            await addDoc(collection(db, 'adminLogs'), auditLog);

            // Reload winner list
            const winSnap = await getDocs(query(collection(db, 'winners'), where('competitionId', '==', selectedCompId)));
            setWinners(winSnap.docs.map(d => ({ id: d.id, ...d.data() })));
            setMsg({ type: 'success', text: `Selected ${participant.name} as Rank #${calculatedRank} winner!` });
        } catch (err) {
            setMsg({ type: 'error', text: 'Error selecting winner: ' + err.message });
        }
        setProcessing(false);
    };

    // Auto-Select Top 3 Calculated Winners
    const handleAutoSelectTopWinners = async () => {
        if (isPublished) return;
        if (participants.length === 0) {
            setMsg({ type: 'error', text: 'No participant runs recorded for this tournament.' });
            return;
        }

        const topWinners = participants.filter(p => p.rank <= 3 && p.hasPrize !== false);
        setProcessing(true);
        try {
            for (const p of topWinners) {
                const certId = generateCertificateId();
                await addDoc(collection(db, 'winners'), {
                    competitionId: selectedCompId,
                    competitionTitle: selectedComp?.title || 'Tournament',
                    studentId: p.studentId || p.id,
                    studentNameSnapshot: p.name,
                    name: p.name,
                    rank: p.rank,
                    wpm: p.wpm || 0,
                    accuracy: p.accuracy || 0,
                    score: p.score || 0,
                    mistakes: p.mistakes || 0,
                    prize: p.prize || 0,
                    paymentStatus: 'pending',
                    certificateId: certId,
                    certificateStatus: 'issued',
                    winnerStatus: 'selected',
                    winnerPublished: false,
                    instituteId,
                    resultDate: new Date().toISOString(),
                    createdAt: new Date().toISOString(),
                });
            }

            const winSnap = await getDocs(query(collection(db, 'winners'), where('competitionId', '==', selectedCompId)));
            setWinners(winSnap.docs.map(d => ({ id: d.id, ...d.data() })));
            setMsg({ type: 'success', text: `Auto-selected top ${topWinners.length} podium winners!` });
        } catch (err) {
            setMsg({ type: 'error', text: 'Auto-select error: ' + err.message });
        }
        setProcessing(false);
    };

    // Publish Winners to Public Hall of Fame
    const handlePublishWinners = async () => {
        if (winners.length === 0) {
            setMsg({ type: 'error', text: 'Please select at least 1 winner before publishing.' });
            return;
        }
        if (!window.confirm(`Publish official winners for "${selectedComp?.title}" to the Public Hall of Fame?`)) {
            return;
        }

        setProcessing(true);
        try {
            // Update competition document
            const contendersList = participants.map(p => ({
                rank: p.rank,
                name: p.name,
                studentId: p.studentId || p.id,
                wpm: p.wpm || 0,
                accuracy: p.accuracy || 0,
                score: p.score || 0,
                mistakes: p.mistakes || 0,
                prize: p.prize || 0,
            }));

            const finalPayoutDate = payoutDate || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

            await updateDoc(doc(db, 'competitions', selectedCompId), {
                winnerPublished: true,
                status: 'completed',
                payoutDate: finalPayoutDate,
                allContendersSnapshot: contendersList,
                winnerPublishedAt: new Date().toISOString(),
                winnerPublishedBy: userData?.name || 'admin',
            });

            // Update all winner documents to published
            for (const w of winners) {
                await updateDoc(doc(db, 'winners', w.id), {
                    winnerStatus: 'published',
                    winnerPublished: true,
                    payoutDate: finalPayoutDate,
                    allContendersSnapshot: contendersList,
                    publishedAt: new Date().toISOString(),
                });
            }

            // Audit log
            const auditLog = createAuditRecord({
                actorId: userData?.uid || 'admin',
                actorName: userData?.name || 'Administrator',
                actorRole: 'admin',
                instituteId,
                action: AUDIT_ACTIONS.RESULT_PUBLISHED,
                category: AUDIT_CATEGORIES.RESULT,
                targetType: 'competition_winners',
                targetId: selectedCompId,
                severity: AUDIT_SEVERITY.HIGH,
                metadata: {
                    competitionTitle: selectedComp?.title,
                    winnerCount: winners.length,
                    totalPrizes: winners.reduce((s, w) => s + (Number(w.prize) || 0), 0),
                },
            });
            await addDoc(collection(db, 'adminLogs'), auditLog);

            setMsg({ type: 'success', text: '🎉 Official winners published to the Public Hall of Fame!' });
        } catch (err) {
            setMsg({ type: 'error', text: 'Publishing error: ' + err.message });
        }
        setProcessing(false);
    };

    // Unpublish / Hide Winners
    const handleUnpublishWinners = async () => {
        if (!window.confirm('Hide winners from the Public Hall of Fame?')) return;
        setProcessing(true);
        try {
            await updateDoc(doc(db, 'competitions', selectedCompId), {
                winnerPublished: false,
            });

            for (const w of winners) {
                await updateDoc(doc(db, 'winners', w.id), {
                    winnerStatus: 'hidden',
                    winnerPublished: false,
                });
            }

            setMsg({ type: 'success', text: 'Winners unpublished and hidden from public view.' });
        } catch (err) {
            setMsg({ type: 'error', text: 'Unpublish error: ' + err.message });
        }
        setProcessing(false);
    };

    // Update Winner Payment Status
    const handleUpdatePaymentStatus = async (winnerId, newStatus) => {
        try {
            await updateDoc(doc(db, 'winners', winnerId), {
                paymentStatus: newStatus,
                paidAt: newStatus === 'paid' ? new Date().toISOString() : null,
            });

            setWinners(prev => prev.map(w => w.id === winnerId ? { ...w, paymentStatus: newStatus } : w));
            setMsg({ type: 'success', text: `Updated prize payout status to: ${newStatus.toUpperCase()}` });
        } catch (err) {
            setMsg({ type: 'error', text: 'Payout status update error: ' + err.message });
        }
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1240px' }}>
            <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ marginBottom: '20px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <FiArrowLeft /> Back to Dashboard
            </button>

            <div className="page-header" style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                        <h1 className="page-title">🏆 Official Winner Selection & Publishing</h1>
                        <p className="page-subtitle">Adjudicate rankings, assign authorized prize allocations, and publish certified champions to the Hall of Fame</p>
                    </div>
                    {isPublished ? (
                        <span style={{ padding: '6px 14px', borderRadius: 'var(--radius-full)', background: 'rgba(16,185,129,0.15)', color: 'var(--accent-success)', fontWeight: 800, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <FiCheck /> Official Winners Published
                        </span>
                    ) : (
                        <span style={{ padding: '6px 14px', borderRadius: 'var(--radius-full)', background: 'rgba(245,158,11,0.15)', color: 'var(--accent-warning)', fontWeight: 800, fontSize: '13px' }}>
                            Draft Selection Mode
                        </span>
                    )}
                </div>
            </div>

            {/* Notification alert */}
            {msg.text && (
                <div style={{
                    padding: '12px 18px', borderRadius: 'var(--radius-md)', marginBottom: '20px', fontSize: '13px', fontWeight: 700,
                    background: msg.type === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
                    border: msg.type === 'error' ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(16,185,129,0.3)',
                    color: msg.type === 'error' ? 'var(--accent-danger)' : 'var(--accent-success)',
                }}>
                    {msg.text}
                </div>
            )}

            {/* Tournament Selector Bar */}
            <div className="glass-card" style={{ padding: '18px 24px', marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: '260px' }}>
                    <label style={{ fontWeight: 800, fontSize: '13px' }}>Tournament:</label>
                    <select
                        className="input"
                        style={{ flex: 1 }}
                        value={selectedCompId}
                        onChange={e => setSelectedCompId(e.target.value)}>
                        {competitions.map(c => (
                            <option key={c.id} value={c.id}>
                                {c.title || 'Untitled'} {c.winnerPublished ? '✓ [Published]' : '[Draft]'} ({c.date || 'No Date'})
                            </option>
                        ))}
                    </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={{ fontWeight: 700, fontSize: '12px', whiteSpace: 'nowrap' }}>📅 Payout Date:</label>
                    <input
                        type="date"
                        className="input"
                        style={{ padding: '6px 10px', fontSize: '12px' }}
                        value={payoutDate}
                        onChange={e => setPayoutDate(e.target.value)}
                        disabled={isPublished}
                    />
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                    {!isPublished ? (
                        <>
                            <button
                                onClick={handleAutoSelectTopWinners}
                                disabled={processing || participants.length === 0}
                                className="btn btn-secondary btn-sm"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <FiAward /> Auto-Select Podium
                            </button>
                            <button
                                onClick={handlePublishWinners}
                                disabled={processing || winners.length === 0}
                                className="btn btn-primary btn-sm"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'var(--accent-success)' }}>
                                <FiCheck /> Publish to Hall of Fame
                            </button>
                        </>
                    ) : (
                        <button
                            onClick={handleUnpublishWinners}
                            disabled={processing}
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--accent-danger)' }}>
                            <FiEyeOff /> Unpublish Winners
                        </button>
                    )}
                </div>
            </div>

            {/* 2-Column Adjudication Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '20px' }}>

                {/* ═══ LEFT: FINAL RANKINGS & SELECTION ═══ */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiAward /> 1. Final Participant Standings
                    </h3>

                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table" style={{ fontSize: '12px' }}>
                            <thead>
                                <tr>
                                    <th>Rank</th>
                                    <th>Student</th>
                                    <th>WPM</th>
                                    <th>Score</th>
                                    <th>Calculated Prize</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {participants.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                                            No participant runs recorded for this tournament.
                                        </td>
                                    </tr>
                                ) : (
                                    participants.map(p => {
                                        const isAlreadySelected = winners.some(w => (w.studentId === p.studentId || w.studentId === p.id) && w.rank === p.rank);
                                        return (
                                            <tr key={p.id}>
                                                <td style={{ fontWeight: 800 }}>
                                                    {p.rank === 1 ? '🥇 1st' : p.rank === 2 ? '🥈 2nd' : p.rank === 3 ? '🥉 3rd' : `#${p.rank}`}
                                                </td>
                                                <td>
                                                    <div style={{ fontWeight: 700 }}>{p.name}</div>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{p.accuracy}% Acc</div>
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>{p.wpm}</td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--rank-gold)' }}>{p.score}</td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: p.prize > 0 ? 'var(--accent-success)' : 'var(--text-muted)' }}>
                                                    {p.prize > 0 ? `₹${p.prize}` : '₹0'}
                                                </td>
                                                <td>
                                                    {isAlreadySelected ? (
                                                        <span style={{ fontSize: '11px', color: 'var(--accent-success)', fontWeight: 800 }}>✓ Selected</span>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleSelectWinner(p)}
                                                            disabled={processing || isPublished}
                                                            className="btn btn-secondary btn-sm"
                                                            style={{ fontSize: '11px', padding: '4px 8px' }}>
                                                            Select Winner
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* ═══ RIGHT: OFFICIAL WINNERS & PAYOUTS ═══ */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiShield /> 2. Official Winner Records & Payouts ({winners.length})
                    </h3>

                    {winners.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted)', fontSize: '13px' }}>
                            No winners selected yet. Click "Select Winner" or "Auto-Select Podium" to assign official winners.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {winners.map(w => (
                                <div key={w.id} style={{
                                    padding: '14px 16px', borderRadius: 'var(--radius-md)', background: 'var(--bg-input)',
                                    border: '1px solid var(--bg-glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                                }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <span style={{ fontSize: '16px' }}>{w.rank === 1 ? '🥇' : w.rank === 2 ? '🥈' : '🥉'}</span>
                                            <span style={{ fontWeight: 800, fontSize: '14px' }}>{w.name || w.studentNameSnapshot}</span>
                                            <span style={{ fontSize: '11px', color: 'var(--accent-primary)', fontWeight: 700 }}>({w.wpm} WPM)</span>
                                        </div>
                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                                            Certificate: <strong>{w.certificateId || 'Pending'}</strong> • Prize: <strong style={{ color: 'var(--accent-success)' }}>₹{w.prize}</strong>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <select
                                            className="input input-sm"
                                            style={{ fontSize: '11px', width: '110px' }}
                                            value={w.paymentStatus || 'pending'}
                                            onChange={e => handleUpdatePaymentStatus(w.id, e.target.value)}>
                                            <option value="pending">Pending</option>
                                            <option value="approved">Approved</option>
                                            <option value="processing">Processing</option>
                                            <option value="paid">Paid</option>
                                        </select>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
