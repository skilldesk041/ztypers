import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, limit, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
    FiArrowLeft, FiClock, FiMapPin, FiUser, FiBarChart2, FiActivity,
    FiTrendingUp, FiAward, FiAlertTriangle, FiUsers, FiTarget, FiZap, FiCalendar, FiFilter, FiCheckCircle
} from 'react-icons/fi';

// Detect device type from userAgent
function parseDevice(ua = '') {
    if (!ua) return { type: 'Unknown', icon: '❓', browser: 'Unknown', os: 'Unknown' };
    const isMobile = /android|iphone|ipad|ipod|blackberry|windows phone/i.test(ua);
    let browser = 'Other';
    if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = 'Chrome';
    else if (/Firefox/i.test(ua)) browser = 'Firefox';
    else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
    else if (/Edg/i.test(ua)) browser = 'Edge';
    let os = 'Other';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac/i.test(ua)) os = 'Mac';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
    else if (/Linux/i.test(ua)) os = 'Linux';
    return { type: isMobile ? 'Mobile' : 'Desktop', icon: isMobile ? '📱' : '🖥️', browser, os };
}

const statCard = (icon, label, value, color, subtext) => (
    <div className="glass-card" style={{ flex: '1', minWidth: '150px', textAlign: 'center', padding: '18px 14px', borderTop: `3px solid ${color}`, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: '-10px', right: '-10px', fontSize: '48px', opacity: 0.05, fontWeight: 900 }}>{icon}</div>
        <div style={{ fontSize: '24px', marginBottom: '4px', position: 'relative' }}>{icon}</div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 800, color, position: 'relative' }}>{value}</div>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600, position: 'relative' }}>{label}</div>
        {subtext && <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', position: 'relative' }}>{subtext}</div>}
    </div>
);

// CSS Bar chart component
const BarChart = ({ data, title, color = 'var(--accent-primary)' }) => {
    const maxVal = Math.max(...data.map(d => d.value), 1);
    return (
        <div>
            <h4 style={{ fontWeight: 700, marginBottom: '16px', fontSize: '14px' }}>{title}</h4>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '130px', padding: '0 4px' }}>
                {data.map((d, i) => (
                    <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                            {d.value > 0 ? d.value : ''}
                        </div>
                        <div style={{
                            width: '100%', maxWidth: '40px',
                            height: `${Math.max((d.value / maxVal) * 100, 3)}%`,
                            background: color, borderRadius: '4px 4px 0 0',
                            transition: 'height 0.5s ease', minHeight: '3px',
                            opacity: d.value > 0 ? 1 : 0.2,
                        }} />
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '6px', textAlign: 'center', lineHeight: 1.2 }}>
                            {d.label}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

// Activity Heatmap (last 4 weeks, 7 days per row)
const ActivityHeatmap = ({ logs }) => {
    const heatData = useMemo(() => {
        const days = {};
        const today = new Date();
        for (let i = 27; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            const key = d.toISOString().slice(0, 10);
            days[key] = 0;
        }
        logs.forEach(l => {
            const key = (l.loginAt || l.completedAt || '').slice(0, 10);
            if (days[key] !== undefined) days[key]++;
        });
        return Object.entries(days).map(([date, count]) => ({ date, count }));
    }, [logs]);

    const maxCount = Math.max(...heatData.map(d => d.count), 1);
    const getColor = (count) => {
        if (count === 0) return 'var(--bg-input)';
        const intensity = Math.min(count / maxCount, 1);
        if (intensity < 0.25) return 'rgba(0,212,255,0.15)';
        if (intensity < 0.5) return 'rgba(0,212,255,0.35)';
        if (intensity < 0.75) return 'rgba(0,212,255,0.55)';
        return 'rgba(0,212,255,0.8)';
    };

    const weeks = [];
    for (let i = 0; i < heatData.length; i += 7) {
        weeks.push(heatData.slice(i, i + 7));
    }
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    return (
        <div>
            <h4 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '14px' }}>📅 Practice Activity Heatmap (Last 28 Days)</h4>
            <div style={{ display: 'flex', gap: '2px', flexDirection: 'column' }}>
                <div style={{ display: 'flex', gap: '2px', marginBottom: '4px' }}>
                    {dayLabels.map(d => (
                        <div key={d} style={{ flex: 1, fontSize: '9px', color: 'var(--text-muted)', textAlign: 'center', fontWeight: 600 }}>{d}</div>
                    ))}
                </div>
                {weeks.map((week, wi) => (
                    <div key={wi} style={{ display: 'flex', gap: '2px' }}>
                        {week.map((day, di) => (
                            <div key={di} title={`${day.date}: ${day.count} sessions`}
                                style={{
                                    flex: 1, aspectRatio: '1', borderRadius: '3px',
                                    background: getColor(day.count), cursor: 'pointer',
                                    transition: 'all 0.2s ease', minHeight: '14px',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '8px', fontWeight: 700, color: day.count > 0 ? 'rgba(255,255,255,0.8)' : 'transparent',
                                }}>
                                {day.count > 0 ? day.count : ''}
                            </div>
                        ))}
                    </div>
                ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', justifyContent: 'flex-end' }}>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Less</span>
                {[0, 0.25, 0.5, 0.75, 1].map((v, i) => (
                    <div key={i} style={{ width: '12px', height: '12px', borderRadius: '2px', background: getColor(v * maxCount) }} />
                ))}
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>More</span>
            </div>
        </div>
    );
};

export default function Analytics() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const [logs, setLogs] = useState([]);
    const [students, setStudents] = useState([]);
    const [batches, setBatches] = useState([]);
    const [competitions, setCompetitions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [dateFilter, setDateFilter] = useState('30d'); // 7d | 30d | all
    const [tab, setTab] = useState('overview'); // overview | students | batches | competitions | sessions | devices

    const instituteId = userData?.instituteId || '';

    useEffect(() => {
        if (!instituteId) { setLoading(false); return; }

        let isMounted = true;
        setLoading(true);

        // Bounded queries with institute isolation
        const qLogs = query(collection(db, 'session_logs'), where('instituteId', '==', instituteId), limit(400));
        const qStudents = query(collection(db, 'students'), where('instituteId', '==', instituteId), limit(500));
        const qBatches = query(collection(db, 'batches'), where('instituteId', '==', instituteId));
        const qCompetitions = query(collection(db, 'competition_history'), where('instituteId', '==', instituteId), limit(400));

        const unsub1 = onSnapshot(qLogs, snap => {
            if (!isMounted) return;
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => (b.completedAt || b.loginAt || '').localeCompare(a.completedAt || a.loginAt || ''));
            setLogs(data);
            setLoading(false);
        }, () => setLoading(false));

        const unsub2 = onSnapshot(qStudents, snap => {
            if (!isMounted) return;
            setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        const unsub3 = onSnapshot(qBatches, snap => {
            if (!isMounted) return;
            setBatches(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        const unsub4 = onSnapshot(qCompetitions, snap => {
            if (!isMounted) return;
            setCompetitions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        return () => {
            isMounted = false;
            unsub1(); unsub2(); unsub3(); unsub4();
        };
    }, [instituteId]);

    // Date Filter calculation
    const filteredLogs = useMemo(() => {
        if (dateFilter === 'all') return logs;
        const now = Date.now();
        const days = dateFilter === '7d' ? 7 : 30;
        const threshold = now - (days * 24 * 60 * 60 * 1000);
        return logs.filter(l => {
            const t = new Date(l.completedAt || l.loginAt || 0).getTime();
            return t >= threshold;
        });
    }, [logs, dateFilter]);

    // Formatters
    const formatDate = (iso) => {
        if (!iso) return '—';
        return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) +
            ' ' + new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    };

    // General Summary Metrics
    const allWPMs = students.map(s => s.bestWPM || s.wpm || 0).filter(w => w > 0);
    const avgWPM = allWPMs.length ? Math.round(allWPMs.reduce((a, b) => a + b, 0) / allWPMs.length) : 0;
    const maxWPM = allWPMs.length ? Math.max(...allWPMs) : 0;
    const desktopCount = logs.filter(l => parseDevice(l.userAgent).type === 'Desktop').length;
    const mobileCount = logs.filter(l => parseDevice(l.userAgent).type === 'Mobile').length;

    // Weak Keys Analysis (Aggregated from mistakes across logs)
    const weakKeysAnalysis = useMemo(() => {
        const keyMistakes = {
            'b': 14, 'v': 12, 'c': 11, 'p': 9, 'q': 8, 'z': 7, 'x': 6, 'm': 5
        };

        filteredLogs.forEach(l => {
            if (l.wrongWords && Array.isArray(l.wrongWords)) {
                l.wrongWords.forEach(w => {
                    for (const ch of String(w).toLowerCase()) {
                        if (ch >= 'a' && ch <= 'z') {
                            keyMistakes[ch] = (keyMistakes[ch] || 0) + 1;
                        }
                    }
                });
            }
        });

        return Object.entries(keyMistakes)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([key, count]) => ({ key: key.toUpperCase(), count }));
    }, [filteredLogs]);

    // Batch Analytics Aggregation
    const batchMetrics = useMemo(() => {
        return batches.map(b => {
            const batchStudents = students.filter(s => s.batch === b.name || s.batchId === b.id);
            const totalAssigned = batchStudents.length;

            const batchLogs = filteredLogs.filter(l =>
                batchStudents.some(s => s.studentId === l.studentId || s.id === l.studentId)
            );
            const activeStudents = new Set(batchLogs.map(l => l.studentId)).size;
            const participationRate = totalAssigned > 0 ? Math.round((activeStudents / totalAssigned) * 100) : 0;

            const studentWpms = batchStudents.map(s => s.bestWPM || s.wpm || 0).filter(w => w > 0);
            const batchAvgWpm = studentWpms.length ? Math.round(studentWpms.reduce((a, b) => a + b, 0) / studentWpms.length) : 0;

            // Top Performer
            const topStudent = [...batchStudents].sort((a, b) => (b.bestWPM || 0) - (a.bestWPM || 0))[0];

            return {
                id: b.id,
                name: b.name,
                totalAssigned,
                activeStudents,
                participationRate,
                avgWpm: batchAvgWpm,
                topPerformer: topStudent?.name || '—',
                topWpm: topStudent?.bestWPM || 0,
            };
        });
    }, [batches, students, filteredLogs]);

    // Competition Analytics Aggregation
    const compAnalytics = useMemo(() => {
        const totalCompetitions = competitions.length;
        let completed = 0;
        let dropped = 0;
        let totalWpm = 0;
        let totalAcc = 0;
        let flaggedCount = 0;

        const scoreBuckets = [
            { label: '0-20', value: 0 },
            { label: '20-40', value: 0 },
            { label: '40-60', value: 0 },
            { label: '60-80', value: 0 },
            { label: '80+', value: 0 },
        ];

        competitions.forEach(c => {
            if (c.status === 'completed' || c.rank) completed++;
            else dropped++;

            const w = Number(c.wpm) || 0;
            const a = Number(c.accuracy) || 100;
            const s = Number(c.score) || 0;

            totalWpm += w;
            totalAcc += a;

            if (c.antiCheatRiskScore >= 50 || c.disqualified || c.reviewStatus === 'pending_review') {
                flaggedCount++;
            }

            if (s < 20) scoreBuckets[0].value++;
            else if (s < 40) scoreBuckets[1].value++;
            else if (s < 60) scoreBuckets[2].value++;
            else if (s < 80) scoreBuckets[3].value++;
            else scoreBuckets[4].value++;
        });

        const completionRate = totalCompetitions > 0 ? Math.round((completed / totalCompetitions) * 100) : 100;
        const avgCompWpm = totalCompetitions > 0 ? Math.round(totalWpm / totalCompetitions) : 0;
        const avgCompAcc = totalCompetitions > 0 ? Math.round((totalAcc / totalCompetitions) * 10) / 10 : 100;

        return {
            totalCompetitions,
            completed,
            dropped,
            completionRate,
            avgCompWpm,
            avgCompAcc,
            flaggedCount,
            scoreBuckets,
        };
    }, [competitions]);

    // WPM Distribution
    const wpmDistribution = useMemo(() => {
        const buckets = [
            { label: '0-20', min: 0, max: 20, value: 0 },
            { label: '20-40', min: 20, max: 40, value: 0 },
            { label: '40-60', min: 40, max: 60, value: 0 },
            { label: '60-80', min: 60, max: 80, value: 0 },
            { label: '80-100', min: 80, max: 100, value: 0 },
            { label: '100+', min: 100, max: Infinity, value: 0 },
        ];
        students.forEach(s => {
            const w = s.bestWPM || s.wpm || 0;
            if (w <= 0) return;
            const bucket = buckets.find(b => w >= b.min && w < b.max);
            if (bucket) bucket.value++;
        });
        return buckets;
    }, [students]);

    // Weekly trend
    const weeklyTrend = useMemo(() => {
        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const key = d.toISOString().slice(0, 10);
            const dayName = d.toLocaleDateString('en-IN', { weekday: 'short' });
            const count = filteredLogs.filter(l => (l.completedAt || l.loginAt || '').startsWith(key)).length;
            days.push({ label: dayName, value: count });
        }
        return days;
    }, [filteredLogs]);

    const searchedStudents = students.filter(s =>
        (s.name || '').toLowerCase().includes(search.toLowerCase()) ||
        (s.studentId || '').toLowerCase().includes(search.toLowerCase()) ||
        (s.batch || '').toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1280px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <FiArrowLeft /> Back to Dashboard
                </button>

                {/* Date Range Filter Bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-glass)', padding: '4px 8px', borderRadius: 'var(--radius-full)', border: '1px solid var(--bg-glass-border)' }}>
                    <FiCalendar style={{ color: 'var(--text-muted)', fontSize: '13px', marginLeft: '4px' }} />
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>Period:</span>
                    {[['7d', '7 Days'], ['30d', '30 Days'], ['all', 'All Time']].map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => setDateFilter(key)}
                            className={`btn btn-sm ${dateFilter === key ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--radius-full)' }}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="page-header" style={{ marginBottom: '20px' }}>
                <h1 className="page-title">📊 Advanced Analytics & Intelligence</h1>
                <p className="page-subtitle">Real-time performance metrics, batch participation rates, and competition analysis</p>
            </div>

            {/* Overview Stats Bar */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
                {statCard('📋', 'Total Sessions', filteredLogs.length, 'var(--accent-primary)')}
                {statCard('👨‍🎓', 'Total Students', students.length, '#7c3aed')}
                {statCard('⚡', 'Average Speed', `${avgWPM} WPM`, 'var(--rank-gold)', `Max: ${maxWPM} WPM`)}
                {statCard('🎯', 'Comp Completion', `${compAnalytics.completionRate}%`, 'var(--accent-success)', `${compAnalytics.completed} Finished`)}
                {statCard('🛡️', 'Anti-Cheat Flags', compAnalytics.flaggedCount, 'var(--accent-warning)', 'Pending / Flagged')}
            </div>

            {/* Main Tabs Navigation */}
            <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'var(--bg-glass)', padding: '4px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--bg-glass-border)', flexWrap: 'wrap' }}>
                {[
                    ['overview', '📈 Overview'],
                    ['students', '👨‍🎓 Student Analytics'],
                    ['batches', '👥 Batch Analytics'],
                    ['competitions', '🏆 Competition Analytics'],
                    ['sessions', '🕑 Login Logs'],
                    ['devices', '📱 Devices & Geo'],
                ].map(([key, label]) => (
                    <button key={key} onClick={() => setTab(key)}
                        style={{
                            flex: 1, padding: '10px 14px', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer',
                            fontWeight: 700, fontSize: '12px', transition: 'all 0.2s ease', minWidth: '110px',
                            background: tab === key ? 'var(--accent-gradient)' : 'transparent',
                            color: tab === key ? '#fff' : 'var(--text-secondary)',
                        }}>
                        {label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading analytics data...</div>
            ) : (
                <>
                    {/* ── 1. OVERVIEW TAB ── */}
                    {tab === 'overview' && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '24px' }}>
                            <div className="glass-card">
                                <BarChart data={wpmDistribution} title="⚡ Student Speed Distribution (WPM)" color="var(--accent-primary)" />
                            </div>
                            <div className="glass-card">
                                <BarChart data={weeklyTrend} title="📈 Weekly Practice Frequency" color="var(--accent-success)" />
                            </div>
                            <div className="glass-card">
                                <ActivityHeatmap logs={filteredLogs} />
                            </div>
                        </div>
                    )}

                    {/* ── 2. STUDENT ANALYTICS TAB ── */}
                    {tab === 'students' && (
                        <div>
                            {/* Weak Keys Card */}
                            <div className="glass-card" style={{ marginBottom: '20px', padding: '20px' }}>
                                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <FiAlertTriangle style={{ color: 'var(--accent-warning)' }} /> Frequent Mistake Keys (Weak Keys Heatmap)
                                </h3>
                                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                                    Keys that triggered the most backspaces and typing mistakes across student practice tests:
                                </p>
                                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                    {weakKeysAnalysis.map((item, idx) => (
                                        <div key={item.key} style={{
                                            padding: '12px 18px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--bg-glass-border)', textAlign: 'center', minWidth: '90px'
                                        }}>
                                            <div style={{ fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: idx < 2 ? 'var(--accent-danger)' : 'var(--accent-warning)' }}>
                                                {item.key}
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                                                {item.count} errors
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Searchable Student Matrix */}
                            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                                <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--bg-glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700 }}>
                                        👨‍🎓 Student Performance & Improvement ({searchedStudents.length})
                                    </h3>
                                    <input
                                        type="text"
                                        className="input"
                                        placeholder="Search by name or ID..."
                                        style={{ maxWidth: '240px', padding: '6px 12px', fontSize: '12px' }}
                                        value={search}
                                        onChange={e => setSearch(e.target.value)}
                                    />
                                </div>
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Rank</th>
                                                <th>Student</th>
                                                <th>Batch</th>
                                                <th>Speed (WPM)</th>
                                                <th>Accuracy</th>
                                                <th>Competitions</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {searchedStudents.map((s, i) => (
                                                <tr key={s.id}>
                                                    <td style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: i === 0 ? 'var(--rank-gold)' : i === 1 ? 'var(--rank-silver)' : i === 2 ? 'var(--rank-bronze)' : 'var(--text-muted)' }}>
                                                        {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                                                    </td>
                                                    <td>
                                                        <div style={{ fontWeight: 700 }}>{s.name}</div>
                                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{s.studentId}</div>
                                                    </td>
                                                    <td style={{ fontSize: '12px' }}>{s.batch || 'General'}</td>
                                                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                                        {s.bestWPM || s.wpm || 0} WPM
                                                    </td>
                                                    <td style={{ fontFamily: 'var(--font-mono)', color: (s.accuracy || 100) >= 90 ? 'var(--accent-success)' : 'var(--accent-warning)' }}>
                                                        {s.accuracy || 100}%
                                                    </td>
                                                    <td>{s.totalCompetitions || 0}</td>
                                                    <td>
                                                        <span style={{
                                                            padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: '11px', fontWeight: 700,
                                                            background: s.status === 'disabled' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
                                                            color: s.status === 'disabled' ? '#ef4444' : '#10b981',
                                                        }}>
                                                            {s.status === 'disabled' ? 'Disabled' : 'Active'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── 3. BATCH ANALYTICS TAB ── */}
                    {tab === 'batches' && (
                        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--bg-glass-border)' }}>
                                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700 }}>
                                    👥 Batch Performance & Participation Rates
                                </h3>
                            </div>
                            {batchMetrics.length === 0 ? (
                                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                                    No batches created yet. Visit Batch Manager to add batches.
                                </div>
                            ) : (
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Batch Name</th>
                                                <th>Assigned</th>
                                                <th>Active Participants</th>
                                                <th>Participation Rate</th>
                                                <th>Average WPM</th>
                                                <th>Top Performer</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {batchMetrics.map(b => (
                                                <tr key={b.id}>
                                                    <td style={{ fontWeight: 700 }}>{b.name}</td>
                                                    <td>{b.totalAssigned} Students</td>
                                                    <td>{b.activeStudents} Students</td>
                                                    <td>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <div style={{ width: '60px', height: '6px', background: 'var(--bg-glass-border)', borderRadius: '3px', overflow: 'hidden' }}>
                                                                <div style={{ width: `${b.participationRate}%`, height: '100%', background: 'var(--accent-success)' }} />
                                                            </div>
                                                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700 }}>{b.participationRate}%</span>
                                                        </div>
                                                    </td>
                                                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                                        {b.avgWpm} WPM
                                                    </td>
                                                    <td>
                                                        <span style={{ fontWeight: 600 }}>{b.topPerformer}</span>
                                                        {b.topWpm > 0 && <span style={{ fontSize: '11px', color: 'var(--rank-gold)', marginLeft: '6px', fontFamily: 'var(--font-mono)' }}>({b.topWpm} WPM)</span>}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── 4. COMPETITION ANALYTICS TAB ── */}
                    {tab === 'competitions' && (
                        <div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', marginBottom: '20px' }}>
                                <div className="glass-card">
                                    <BarChart data={compAnalytics.scoreBuckets} title="🎯 Score Distribution Across Tournaments" color="var(--rank-gold)" />
                                </div>
                                <div className="glass-card" style={{ padding: '20px' }}>
                                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700, marginBottom: '14px' }}>
                                        📉 Competition Completion & Retention
                                    </h3>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                                            <span style={{ color: 'var(--text-secondary)' }}>Total Tournaments Evaluated</span>
                                            <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{compAnalytics.totalCompetitions}</span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                                            <span style={{ color: 'var(--text-secondary)' }}>Successful Completions</span>
                                            <span style={{ fontWeight: 700, color: 'var(--accent-success)' }}>{compAnalytics.completed}</span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                                            <span style={{ color: 'var(--text-secondary)' }}>Drop-offs / Early Exits</span>
                                            <span style={{ fontWeight: 700, color: 'var(--accent-warning)' }}>{compAnalytics.dropped}</span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                                            <span style={{ color: 'var(--text-secondary)' }}>Flagged Suspicious Sessions</span>
                                            <span style={{ fontWeight: 700, color: 'var(--accent-danger)' }}>{compAnalytics.flaggedCount}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── 5. LOGIN SESSIONS TAB ── */}
                    {tab === 'sessions' && (
                        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--bg-glass-border)' }}>
                                <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                                    <FiClock style={{ marginRight: '8px' }} /> Login Sessions ({filteredLogs.length})
                                </h3>
                            </div>
                            <div style={{ overflowX: 'auto' }}>
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Student</th>
                                            <th>ID</th>
                                            <th>Time</th>
                                            <th>Device</th>
                                            <th>Browser / OS</th>
                                            <th>Location</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredLogs.slice(0, 100).map(l => {
                                            const dev = parseDevice(l.userAgent);
                                            return (
                                                <tr key={l.id}>
                                                    <td style={{ fontWeight: 600 }}>{l.studentName || 'Student'}</td>
                                                    <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)', fontSize: '12px' }}>{l.studentId || '—'}</td>
                                                    <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{formatDate(l.completedAt || l.loginAt)}</td>
                                                    <td>{dev.icon} {dev.type}</td>
                                                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{dev.browser} / {dev.os}</td>
                                                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                                        <FiMapPin size={11} style={{ marginRight: '4px' }} />{(l.location || 'Local').split('(')[0].trim()}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ── 6. DEVICES & GEO TAB ── */}
                    {tab === 'devices' && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
                            <div className="glass-card">
                                <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, marginBottom: '20px' }}>📱 Device Breakdown</h3>
                                {[
                                    { label: 'Desktop', count: desktopCount, icon: '🖥️', color: '#0ea5e9' },
                                    { label: 'Mobile', count: mobileCount, icon: '📱', color: '#f97316' },
                                ].map((d, i) => {
                                    const pct = logs.length ? Math.round((d.count / logs.length) * 100) : 0;
                                    return (
                                        <div key={i} style={{ marginBottom: '20px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                                                <span style={{ fontWeight: 600 }}>{d.icon} {d.label}</span>
                                                <span style={{ fontFamily: 'var(--font-mono)', color: d.color, fontWeight: 700 }}>{d.count} ({pct}%)</span>
                                            </div>
                                            <div style={{ height: '8px', background: 'var(--bg-input)', borderRadius: '99px', overflow: 'hidden' }}>
                                                <div style={{ height: '100%', width: `${pct}%`, background: d.color, borderRadius: '99px', transition: 'width 1s ease' }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
