import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useStudentAuth } from '../../context/StudentAuthContext';
import StudentPortalLayout from '../../components/StudentPortalLayout';
import { FiClock, FiFilter, FiSearch, FiZap, FiTarget } from 'react-icons/fi';

export default function PracticeHistory() {
    const { student, isStudentAuthenticated, loading } = useStudentAuth();
    const [history, setHistory] = useState([]);
    const [filter, setFilter] = useState('all');
    const [dataLoading, setDataLoading] = useState(true);

    useEffect(() => {
        if (!student?.id) return;

        const loadHistory = async () => {
            try {
                const q = query(
                    collection(db, 'session_logs'),
                    where('studentId', '==', student.id),
                    limit(150)
                );
                const snap = await getDocs(q);
                const logs = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (b.completedAt || b.createdAt || b.loginAt || '').localeCompare(a.completedAt || a.createdAt || a.loginAt || ''));
                setHistory(logs);
            } catch (err) {
                console.error('Error fetching practice history:', err);
            } finally {
                setDataLoading(false);
            }
        };

        loadHistory();
    }, [student?.id]);

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading...</div>;
    if (!isStudentAuthenticated) return <Navigate to="/playground" replace />;

    const filteredLogs = history.filter(item => {
        if (filter === '90plus') return (item.accuracy || 0) >= 90;
        if (filter === '50wpm') return (item.wpm || 0) >= 50;
        return true;
    });

    return (
        <StudentPortalLayout>
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{
                    padding: '16px 20px', borderBottom: '1px solid var(--bg-glass-border)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiClock style={{ color: 'var(--accent-primary)' }} /> Complete Practice History
                    </h3>

                    {/* Filter Pills */}
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                            onClick={() => setFilter('all')}
                            className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11px', padding: '4px 12px' }}>
                            All ({history.length})
                        </button>
                        <button
                            onClick={() => setFilter('90plus')}
                            className={`btn btn-sm ${filter === '90plus' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11px', padding: '4px 12px' }}>
                            🎯 High Accuracy (&ge;90%)
                        </button>
                        <button
                            onClick={() => setFilter('50wpm')}
                            className={`btn btn-sm ${filter === '50wpm' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11px', padding: '4px 12px' }}>
                            ⚡ Fast (&ge;50 WPM)
                        </button>
                    </div>
                </div>

                {dataLoading ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading records...</div>
                ) : filteredLogs.length === 0 ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                        No practice sessions match the selected filter.
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Date & Time</th>
                                    <th>Speed</th>
                                    <th>Accuracy</th>
                                    <th>Score</th>
                                    <th>Total Typed</th>
                                    <th>Errors</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredLogs.map((log, index) => (
                                    <tr key={log.id}>
                                        <td style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{index + 1}</td>
                                        <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                            {log.completedAt ? new Date(log.completedAt).toLocaleString() : 'N/A'}
                                        </td>
                                        <td style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)' }}>
                                            {log.wpm} WPM
                                        </td>
                                        <td style={{
                                            fontFamily: 'var(--font-mono)',
                                            color: (log.accuracy || 0) >= 90 ? 'var(--accent-success)' : 'var(--accent-warning)'
                                        }}>
                                            {log.accuracy}%
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--rank-gold)' }}>
                                            {log.score || Math.round(((log.wpm || 0) * (log.accuracy || 100)) / 100)}
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                                            {log.totalKeystrokes || log.totalTyped || '-'}
                                        </td>
                                        <td style={{ color: 'var(--accent-danger)' }}>
                                            {log.mistakes || 0}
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
