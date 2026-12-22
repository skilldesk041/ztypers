import { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useStudentAuth } from '../../context/StudentAuthContext';
import StudentPortalLayout from '../../components/StudentPortalLayout';
import {
    FiZap, FiTarget, FiAward, FiTrendingUp, FiActivity, FiClock, FiPlay,
    FiChevronRight, FiCheckCircle, FiDollarSign, FiUsers
} from 'react-icons/fi';

export default function StudentDashboard() {
    const { student, isStudentAuthenticated, loading } = useStudentAuth();
    const [stats, setStats] = useState({
        currentWpm: 0,
        bestWpm: 0,
        avgWpm: 0,
        avgAccuracy: 100,
        bestScore: 0,
        totalPractice: 0,
        totalCompetitions: 0,
        currentRank: '-',
        improvementPercent: 0,
    });
    const [recentResults, setRecentResults] = useState([]);
    const [upcomingEvents, setUpcomingEvents] = useState([]);
    const [dataLoading, setDataLoading] = useState(true);

    useEffect(() => {
        if (!student?.id) return;

        const loadDashboardData = async () => {
            try {
                // 1. Fetch practice sessions
                const practiceQ = query(
                    collection(db, 'session_logs'),
                    where('studentId', '==', student.id),
                    limit(100)
                );
                const practiceSnap = await getDocs(practiceQ);
                const practiceLogs = practiceSnap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (b.completedAt || b.createdAt || b.loginAt || '').localeCompare(a.completedAt || a.createdAt || a.loginAt || ''));

                // 2. Fetch student document for stored high scores
                const studentDoc = await getDoc(doc(db, 'students', student.id));
                const studentData = studentDoc.exists() ? studentDoc.data() : {};

                // 3. Fetch upcoming published tournament events with prize pools
                const eventsQ = query(
                    collection(db, 'events'),
                    where('published', '==', true),
                    limit(3)
                );
                const eventsSnap = await getDocs(eventsQ);
                const eventsList = eventsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
                setUpcomingEvents(eventsList);

                // 4. Compute metrics
                const totalPractice = practiceLogs.length;
                let bestWpm = studentData.bestWpm || 0;
                let bestScore = studentData.bestScore || 0;
                let currentWpm = practiceLogs[0]?.wpm || studentData.wpm || 0;

                let sumWpm = 0;
                let sumAcc = 0;

                practiceLogs.forEach(p => {
                    const w = Number(p.wpm) || 0;
                    const a = Number(p.accuracy) || 0;
                    const s = Number(p.score) || 0;
                    sumWpm += w;
                    sumAcc += a;
                    if (w > bestWpm) bestWpm = w;
                    if (s > bestScore) bestScore = s;
                });

                const avgWpm = totalPractice > 0 ? Math.round(sumWpm / totalPractice) : currentWpm;
                const avgAccuracy = totalPractice > 0 ? Math.round((sumAcc / totalPractice) * 10) / 10 : 100;

                // Improvement calculation (first 3 sessions vs last 3 sessions)
                let improvementPercent = 0;
                if (practiceLogs.length >= 4) {
                    const recent3Avg = (practiceLogs.slice(0, 3).reduce((acc, curr) => acc + (curr.wpm || 0), 0)) / 3;
                    const oldest3Avg = (practiceLogs.slice(-3).reduce((acc, curr) => acc + (curr.wpm || 0), 0)) / 3;
                    if (oldest3Avg > 0) {
                        improvementPercent = Math.round(((recent3Avg - oldest3Avg) / oldest3Avg) * 100);
                    }
                }

                setStats({
                    currentWpm,
                    bestWpm,
                    avgWpm,
                    avgAccuracy,
                    bestScore,
                    totalPractice: studentData.totalSessions || totalPractice,
                    totalCompetitions: studentData.totalCompetitions || 0,
                    currentRank: studentData.rank || '#1',
                    improvementPercent,
                });

                setRecentResults(practiceLogs.slice(0, 5));
            } catch (err) {
                console.error('Error loading student dashboard:', err);
            } finally {
                setDataLoading(false);
            }
        };

        loadDashboardData();
    }, [student?.id]);

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading...</div>;
    if (!isStudentAuthenticated) return <Navigate to="/playground" replace />;

    return (
        <StudentPortalLayout>
            {/* Top Welcome Header */}
            <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                    <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 800, margin: 0 }}>
                        Welcome back, {student?.name || 'Speedster'} 👋
                    </h1>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 0 0' }}>
                        Track your typing velocity, enter championship tournaments, and claim prize rewards.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                    <Link to="/practice" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <FiPlay /> Practice Now
                    </Link>
                </div>
            </div>

            {/* 4 Speed Metrics Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                <div className="glass-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600 }}>
                        <span>Current Speed</span>
                        <FiZap style={{ color: 'var(--accent-primary)' }} />
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)', marginTop: '6px' }}>
                        {stats.currentWpm} <span style={{ fontSize: '13px', fontWeight: 600 }}>WPM</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Last session rate
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600 }}>
                        <span>Best Velocity</span>
                        <FiAward style={{ color: 'var(--rank-gold)' }} />
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--rank-gold)', marginTop: '6px' }}>
                        {stats.bestWpm} <span style={{ fontSize: '13px', fontWeight: 600 }}>WPM</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Personal record
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600 }}>
                        <span>Accuracy Rate</span>
                        <FiTarget style={{ color: 'var(--accent-success)' }} />
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-success)', marginTop: '6px' }}>
                        {stats.avgAccuracy}%
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Lifetime precision
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600 }}>
                        <span>Improvement</span>
                        <FiTrendingUp style={{ color: stats.improvementPercent >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }} />
                    </div>
                    <div style={{
                        fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)',
                        color: stats.improvementPercent >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)',
                        marginTop: '6px'
                    }}>
                        {stats.improvementPercent >= 0 ? `+${stats.improvementPercent}%` : `${stats.improvementPercent}%`}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Speed progression rate
                    </div>
                </div>
            </div>

            {/* Upcoming Tournaments with Prize Pools */}
            {upcomingEvents.length > 0 && (
                <div className="glass-card" style={{ padding: '20px', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <FiAward style={{ color: 'var(--rank-gold)' }} /> Featured Tournaments & Prize Pools
                        </h3>
                        <Link to="/events" style={{ fontSize: '12px', color: 'var(--accent-primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            All Events <FiChevronRight />
                        </Link>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                        {upcomingEvents.map(ev => (
                            <div key={ev.id} style={{
                                padding: '16px', borderRadius: 'var(--radius-md)', background: 'var(--bg-input)',
                                border: '1px solid var(--bg-glass-border)', display: 'flex', flexDirection: 'column', gap: '8px'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <h4 style={{ fontWeight: 800, fontSize: '15px', margin: 0 }}>{ev.title}</h4>
                                    {ev.prize > 0 && (
                                        <span style={{
                                            padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(251,191,36,0.15)',
                                            color: 'var(--rank-gold)', fontWeight: 800, fontSize: '11px'
                                        }}>
                                            ₹{ev.prize} Pool
                                        </span>
                                    )}
                                </div>

                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', gap: '12px' }}>
                                    <span>📅 {ev.eventDate}</span>
                                    <span>🎟️ {ev.entryFee > 0 ? `₹${ev.entryFee}` : 'Free'}</span>
                                    <span>👥 {ev.currentParticipants || 0} Joined</span>
                                </div>

                                <Link to="/events" className="btn btn-sm btn-primary" style={{ marginTop: '8px', justifyContent: 'center' }}>
                                    View Tournament & Prizes
                                </Link>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Middle Section: Quick Actions & Overview Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                <div className="glass-card" style={{ padding: '20px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiActivity style={{ color: 'var(--accent-primary)' }} /> Performance Summary
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Average Typing Speed</span>
                            <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{stats.avgWpm} WPM</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Best Final Score</span>
                            <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--rank-gold)' }}>{stats.bestScore}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Total Practice Tests</span>
                            <span style={{ fontWeight: 700 }}>{stats.totalPractice}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Tournaments Entered</span>
                            <span style={{ fontWeight: 700 }}>{stats.totalCompetitions}</span>
                        </div>
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>
                            🚀 Ready to Practice?
                        </h3>
                        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '16px' }}>
                            Sharpen your typing speed, test different difficulty paragraphs, and track your daily consistency.
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Link to="/practice" className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}>
                            <FiPlay /> Solo Practice
                        </Link>
                        <Link to="/playground" className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }}>
                            🎮 Live Match
                        </Link>
                    </div>
                </div>
            </div>

            {/* Bottom Section: Recent Results Table */}
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{
                    padding: '16px 20px', borderBottom: '1px solid var(--bg-glass-border)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700 }}>
                        🕒 Recent Typing Sessions
                    </h3>
                    <Link to="/student/practice-history" style={{ fontSize: '12px', color: 'var(--accent-primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        View All <FiChevronRight />
                    </Link>
                </div>

                {dataLoading ? (
                    <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>Loading session data...</div>
                ) : recentResults.length === 0 ? (
                    <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                        No practice sessions recorded yet. Complete a practice session to see your progress here!
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Speed</th>
                                    <th>Accuracy</th>
                                    <th>Score</th>
                                    <th>Errors</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recentResults.map(r => (
                                    <tr key={r.id}>
                                        <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                            {r.completedAt ? new Date(r.completedAt).toLocaleDateString() : 'Recent'}
                                        </td>
                                        <td style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)' }}>
                                            {r.wpm} WPM
                                        </td>
                                        <td style={{
                                            fontFamily: 'var(--font-mono)',
                                            color: (r.accuracy || 0) >= 90 ? 'var(--accent-success)' : 'var(--accent-warning)'
                                        }}>
                                            {r.accuracy}%
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--rank-gold)' }}>
                                            {r.score || Math.round(((r.wpm || 0) * (r.accuracy || 100)) / 100)}
                                        </td>
                                        <td style={{ color: 'var(--accent-danger)' }}>
                                            {r.mistakes || 0}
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
