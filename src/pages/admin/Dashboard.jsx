import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, where, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
    FiPlus, FiUsers, FiAward, FiActivity, FiBarChart2, FiSettings, FiPlay,
    FiPackage, FiClipboard, FiClock, FiCalendar, FiUser, FiArrowRight,
    FiDollarSign, FiShield, FiFileText, FiCheckCircle, FiLock
} from 'react-icons/fi';

export default function AdminDashboard() {
    const { userData, institute } = useAuth();
    const [competitions, setCompetitions] = useState([]);
    const [eventCount, setEventCount] = useState(0);
    const [enrollmentCount, setEnrollmentCount] = useState(0);
    const [studentCount, setStudentCount] = useState(0);
    const [featuredComp, setFeaturedComp] = useState(null);
    const [loading, setLoading] = useState(true);

    const instId = userData?.instituteId;

    useEffect(() => {
        if (!instId) { setLoading(false); return; }

        const q = query(collection(db, 'competitions'), where('instituteId', '==', instId));
        const unsub = onSnapshot(q, snap => {
            const comps = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            comps.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setCompetitions(comps);
            if (comps.length > 0) {
                const lockedOrLatest = comps.find(c => c.financialSnapshot?.status === 'locked') || comps[0];
                setFeaturedComp(lockedOrLatest);
            }
            setLoading(false);
        });

        const eventQ = query(collection(db, 'events'), where('instituteId', '==', instId));
        const unsub2 = onSnapshot(eventQ, snap => setEventCount(snap.size));

        const unsub3 = onSnapshot(query(collection(db, 'event_enrollments'), where('instituteId', '==', instId)), snap => setEnrollmentCount(snap.size));

        const studentQ = query(collection(db, 'students'), where('instituteId', '==', instId));
        const unsub4 = onSnapshot(studentQ, snap => setStudentCount(snap.size));

        return () => { unsub(); unsub2(); unsub3(); unsub4(); };
    }, [instId]);

    const activeCount = competitions.filter(c => c.status === 'active').length;

    // Structured 4 Admin Sections
    const adminSections = [
        {
            title: 'OPERATIONS',
            color: 'var(--accent-primary)',
            items: [
                { to: '/admin/students', icon: <FiUsers size={18} />, label: 'Students', desc: 'Directory, CSV import & bulk actions' },
                { to: '/admin/batches', icon: <FiPackage size={18} />, label: 'Batches', desc: 'Organize student groups & schedules' },
                { to: '/admin/playground', icon: <FiPlay size={18} />, label: 'Playground Control', desc: 'Live match host & real-time monitoring' },
                { to: '/admin/events', icon: <FiCalendar size={18} />, label: 'Event Manager', desc: 'Create & manage public tournaments' },
                { to: '/admin/enrollments', icon: <FiClipboard size={18} />, label: 'Enrollments', desc: 'Review & approve student sign-ups' },
            ]
        },
        {
            title: 'PERFORMANCE',
            color: 'var(--accent-success)',
            items: [
                { to: '/admin/analytics', icon: <FiBarChart2 size={18} />, label: 'Advanced Analytics', desc: 'Weak keys, trends & intelligence' },
                { to: '/admin/batch-history', icon: <FiClock size={18} />, label: 'Batch History', desc: 'Historical batch typing logs' },
                { to: '/admin/competition-reports', icon: <FiFileText size={18} />, label: 'Competition Reports', desc: 'Printable / PDF standings & certificates' },
            ]
        },
        {
            title: 'FINANCE',
            color: 'var(--rank-gold)',
            items: [
                { to: '/admin/prize-calculator', icon: <FiDollarSign size={18} />, label: 'Prize Calculator', desc: 'Custom student selection & locked prize engine' },
                { to: '/admin/winners', icon: <FiAward size={18} />, label: 'Winner Management', desc: 'Select, publish champions & issue certificates' },
                { to: '/admin/finance', icon: <FiDollarSign size={18} />, label: 'Finance & Payouts', desc: 'Distributed prizes & enrollment revenues' },
            ]
        },
        {
            title: 'SYSTEM',
            color: '#7c3aed',
            items: [
                { to: '/admin/session-history', icon: <FiActivity size={18} />, label: 'Login Sessions', desc: 'Device & IP verification audit' },
                { to: '/admin/audit-logs', icon: <FiShield size={18} />, label: 'Security & Audit Logs', desc: 'Anti-cheat reviews & admin action history' },
                { to: '/admin/profile', icon: <FiUser size={18} />, label: 'Institute Profile', desc: 'Branding, credentials & settings' },
            ]
        }
    ];

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1200px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                    <h1 className="page-title">⚙️ Admin Command Center</h1>
                    <p className="page-subtitle">
                        {institute?.name || 'Z Typers Academy'} • Administrator Portal
                    </p>
                </div>
                <Link to="/admin/create" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <FiPlus /> Host Match
                </Link>
            </div>

            {/* Quick Metrics */}
            <div className="grid-4" style={{ marginBottom: '24px' }}>
                {[
                    { icon: <FiAward size={20} />, value: competitions.length, label: 'Competitions', color: '#00d4ff' },
                    { icon: <FiActivity size={20} />, value: activeCount, label: 'Live Active Matches', color: '#10b981' },
                    { icon: <FiCalendar size={20} />, value: eventCount, label: 'Scheduled Events', color: '#d97706' },
                    { icon: <FiUsers size={20} />, value: studentCount, label: 'Enrolled Students', color: '#7c3aed' },
                ].map((s, i) => (
                    <div key={i} className="glass-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 20px' }}>
                        <div style={{
                            width: '44px', height: '44px', borderRadius: '12px',
                            background: `rgba(${parseInt(s.color.slice(1, 3), 16) || 0}, ${parseInt(s.color.slice(3, 5), 16) || 212}, ${parseInt(s.color.slice(5, 7), 16) || 255}, 0.12)`,
                            color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                            {s.icon}
                        </div>
                        <div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '24px', fontWeight: 800 }}>{s.value}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Quick Prize & Financial Snapshot Card */}
            {featuredComp && (
                <div className="glass-card" style={{
                    padding: '20px 24px', marginBottom: '28px', borderLeft: '4px solid var(--rank-gold)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px'
                }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--rank-gold)' }}>
                                🏆 Tournament Prize Status
                            </span>
                            {featuredComp.financialSnapshot?.status === 'locked' ? (
                                <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(16,185,129,0.15)', color: 'var(--accent-success)', fontSize: '10px', fontWeight: 800 }}>
                                    🔒 PRIZE LOCKED
                                </span>
                            ) : (
                                <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(245,158,11,0.15)', color: 'var(--accent-warning)', fontSize: '10px', fontWeight: 800 }}>
                                    ⚙ DRAFT CONFIG
                                </span>
                            )}
                        </div>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '17px', margin: 0 }}>
                            {featuredComp.title || 'Upcoming Tournament'}
                        </h3>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', gap: '14px', marginTop: '6px', flexWrap: 'wrap' }}>
                            <span>Prize Pool: <strong style={{ color: 'var(--accent-success)' }}>₹{featuredComp.prize || (featuredComp.financialSnapshot ? featuredComp.financialSnapshot.prizePoolPaise / 100 : 0)}</strong></span>
                            <span>1st Prize: <strong style={{ color: 'var(--rank-gold)' }}>₹{featuredComp.financialSnapshot?.distributionRules?.[0]?.amountRupees || Math.round((featuredComp.prize || 0) * 0.5)}</strong></span>
                            <span>Entry Fee: <strong>₹{featuredComp.financialSnapshot ? featuredComp.financialSnapshot.entryFeePaise / 100 : (featuredComp.entryFee || 0)}</strong></span>
                        </div>
                    </div>

                    <Link to={featuredComp.id ? `/admin/prize-calculator/${featuredComp.id}` : '/admin/prize-calculator'} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <FiDollarSign /> Manage Prize
                    </Link>
                </div>
            )}

            {/* 4 Professional Modular Sections */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                {adminSections.map(sec => (
                    <div key={sec.title}>
                        <div style={{
                            fontSize: '11px', fontWeight: 800, letterSpacing: '1.2px', color: sec.color,
                            marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px'
                        }}>
                            ● {sec.title}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                            {sec.items.map(item => (
                                <Link
                                    key={item.to}
                                    to={item.to}
                                    className="glass-card"
                                    style={{
                                        padding: '16px 18px', textDecoration: 'none', color: 'inherit',
                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                        transition: 'all 0.2s ease', borderRadius: 'var(--radius-lg)'
                                    }}
                                    onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.borderColor = 'var(--accent-primary)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'var(--bg-glass-border)'; }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <div style={{
                                            width: '36px', height: '36px', borderRadius: '8px',
                                            background: 'var(--bg-input)', display: 'flex', alignItems: 'center',
                                            justifyContent: 'center', color: 'var(--accent-primary)', flexShrink: 0
                                        }}>
                                            {item.icon}
                                        </div>
                                        <div>
                                            <div style={{ fontWeight: 700, fontSize: '13px' }}>{item.label}</div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>{item.desc}</div>
                                        </div>
                                    </div>
                                    <FiArrowRight style={{ color: 'var(--text-muted)' }} />
                                </Link>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
