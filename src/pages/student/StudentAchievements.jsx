import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useStudentAuth } from '../../context/StudentAuthContext';
import StudentPortalLayout from '../../components/StudentPortalLayout';
import { BADGES } from '../../lib/achievements';
import { FiAward, FiLock, FiCheck } from 'react-icons/fi';

export default function StudentAchievements() {
    const { student, isStudentAuthenticated, loading } = useStudentAuth();
    const [earnedBadges, setEarnedBadges] = useState([]);
    const [dataLoading, setDataLoading] = useState(true);

    useEffect(() => {
        if (!student?.id) return;

        const loadBadges = async () => {
            try {
                const snap = await getDoc(doc(db, 'students', student.id));
                if (snap.exists()) {
                    setEarnedBadges(snap.data().badges || []);
                }
            } catch (err) {
                console.error('Error loading badges:', err);
            } finally {
                setDataLoading(false);
            }
        };

        loadBadges();
    }, [student?.id]);

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading...</div>;
    if (!isStudentAuthenticated) return <Navigate to="/playground" replace />;

    const unlockedCount = earnedBadges.length;
    const totalCount = BADGES.length;
    const progressPercent = Math.round((unlockedCount / totalCount) * 100);

    return (
        <StudentPortalLayout>
            {/* Progress Card */}
            <div className="glass-card" style={{ marginBottom: '20px', padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiAward style={{ color: 'var(--rank-gold)' }} /> Achievement Badges Unlocked
                    </h3>
                    <span style={{ fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)' }}>
                        {unlockedCount} / {totalCount} ({progressPercent}%)
                    </span>
                </div>
                <div style={{ height: '8px', background: 'var(--bg-glass-border)', borderRadius: '4px' }}>
                    <div style={{
                        width: `${progressPercent}%`, height: '100%',
                        background: 'var(--accent-gradient)', borderRadius: '4px', transition: 'width 0.5s ease'
                    }} />
                </div>
            </div>

            {/* Badges Grid */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px'
            }}>
                {BADGES.map(badge => {
                    const isUnlocked = earnedBadges.includes(badge.id);
                    return (
                        <div key={badge.id} className="glass-card" style={{
                            padding: '16px',
                            border: `1px solid ${isUnlocked ? badge.border : 'var(--bg-glass-border)'}`,
                            background: isUnlocked ? badge.bg : 'var(--bg-card)',
                            opacity: isUnlocked ? 1 : 0.6,
                            display: 'flex', gap: '12px', alignItems: 'center'
                        }}>
                            <div style={{
                                width: '44px', height: '44px', borderRadius: '12px',
                                background: isUnlocked ? 'rgba(255,255,255,0.08)' : 'var(--bg-input)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '22px', flexShrink: 0
                            }}>
                                {badge.icon}
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 700, fontSize: '14px', color: isUnlocked ? badge.color : 'var(--text-muted)' }}>
                                    {badge.label}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                    {badge.description}
                                </div>
                            </div>
                            <div>
                                {isUnlocked ? (
                                    <span style={{ color: 'var(--accent-success)', fontSize: '16px' }}><FiCheck /></span>
                                ) : (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}><FiLock /></span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </StudentPortalLayout>
    );
}
