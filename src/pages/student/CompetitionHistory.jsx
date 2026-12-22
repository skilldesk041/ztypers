import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useStudentAuth } from '../../context/StudentAuthContext';
import StudentPortalLayout from '../../components/StudentPortalLayout';
import { FiAward, FiDollarSign, FiClock, FiCheckCircle } from 'react-icons/fi';

export default function CompetitionHistory() {
    const { student, isStudentAuthenticated, loading } = useStudentAuth();
    const [tournaments, setTournaments] = useState([]);
    const [dataLoading, setDataLoading] = useState(true);

    useEffect(() => {
        if (!student?.id) return;

        const loadCompetitions = async () => {
            try {
                const compList = [];

                // 1. Fetch from winners collection where student won
                const winQ = query(
                    collection(db, 'winners'),
                    where('studentId', '==', student.id)
                );
                const winSnap = await getDocs(winQ);
                winSnap.docs.forEach(d => {
                    const data = d.data();
                    compList.push({
                        id: d.id,
                        title: data.batchName || 'Playground Tournament',
                        date: data.date || data.createdAt,
                        rank: data.rank || 1,
                        wpm: data.wpm,
                        score: data.score,
                        prize: data.prize || 0,
                        isWinner: true,
                    });
                });

                // 2. Fetch from competition_history
                const histQ = query(
                    collection(db, 'competition_history'),
                    where('studentId', '==', student.id)
                );
                const histSnap = await getDocs(histQ);
                histSnap.docs.forEach(d => {
                    const data = d.data();
                    if (!compList.some(c => c.id === d.id)) {
                        compList.push({
                            id: d.id,
                            title: data.competitionTitle || data.batchName || 'Live Tournament',
                            date: data.completedAt || data.date,
                            rank: data.rank || '-',
                            wpm: data.wpm,
                            score: data.score,
                            prize: data.prize || 0,
                            isWinner: (data.rank === 1 || data.rank === 2 || data.rank === 3),
                        });
                    }
                });

                setTournaments(compList.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)));
            } catch (err) {
                console.error('Error loading competition history:', err);
            } finally {
                setDataLoading(false);
            }
        };

        loadCompetitions();
    }, [student?.id]);

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading...</div>;
    if (!isStudentAuthenticated) return <Navigate to="/playground" replace />;

    return (
        <StudentPortalLayout>
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{
                    padding: '16px 20px', borderBottom: '1px solid var(--bg-glass-border)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiAward style={{ color: 'var(--rank-gold)' }} /> Tournament & Competition Results
                    </h3>
                </div>

                {dataLoading ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading records...</div>
                ) : tournaments.length === 0 ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                        No tournament records found yet. Join a Live Playground match or upcoming tournament to compete!
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Event / Batch</th>
                                    <th>Date</th>
                                    <th>Final Rank</th>
                                    <th>Speed</th>
                                    <th>Score</th>
                                    <th>Prize</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tournaments.map(t => (
                                    <tr key={t.id}>
                                        <td style={{ fontWeight: 600 }}>{t.title}</td>
                                        <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                            {t.date ? new Date(t.date).toLocaleDateString() : 'Recent'}
                                        </td>
                                        <td style={{
                                            fontFamily: 'var(--font-display)', fontWeight: 800,
                                            color: t.rank === 1 ? 'var(--rank-gold)' : t.rank === 2 ? 'var(--rank-silver)' : t.rank === 3 ? 'var(--rank-bronze)' : 'var(--text-secondary)'
                                        }}>
                                            {t.rank === 1 ? '🥇 1st Place' : t.rank === 2 ? '🥈 2nd Place' : t.rank === 3 ? '🥉 3rd Place' : `#${t.rank}`}
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                            {t.wpm || '-'} WPM
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--rank-gold)' }}>
                                            {t.score || '-'}
                                        </td>
                                        <td>
                                            {t.prize > 0 ? (
                                                <span style={{
                                                    fontSize: '12px', fontWeight: 700, color: 'var(--accent-success)',
                                                    padding: '3px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(5,150,105,0.1)'
                                                }}>
                                                    ₹{t.prize} Won
                                                </span>
                                            ) : (
                                                <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>-</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </StudentPortalLayout>
    );
}
