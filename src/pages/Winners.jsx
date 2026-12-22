import { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot, query, where, limit, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import {
    FiAward, FiZap, FiTarget, FiUsers, FiDollarSign, FiCalendar, FiCheck,
    FiClock, FiSearch, FiFilter, FiShield, FiExternalLink, FiPrinter,
    FiChevronRight, FiX, FiInfo, FiEye, FiCheckCircle
} from 'react-icons/fi';
import Seo from '../components/Seo';

export default function Winners() {
    const { user, isAdmin } = useAuth();
    const admin = user && isAdmin();
    const [winners, setWinners] = useState([]);
    const [competitions, setCompetitions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterDifficulty, setFilterDifficulty] = useState('All');
    const [filterRank, setFilterRank] = useState('All');
    const [filterYear, setFilterYear] = useState('All');

    // Details Modal State for "More Details"
    const [selectedCompDetails, setSelectedCompDetails] = useState(null);

    // 1. Query ONLY authoritative published winners
    useEffect(() => {
        const q = query(
            collection(db, 'winners'),
            where('winnerPublished', '==', true),
            limit(250)
        );

        const unsub = onSnapshot(q, (snap) => {
            const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.resultDate || b.date || b.createdAt || '').localeCompare(a.resultDate || a.date || a.createdAt || ''));
            setWinners(list);
            setLoading(false);
        }, (err) => {
            console.error('Error fetching published winners:', err);
            const fallbackQ = query(collection(db, 'winners'), where('winnerStatus', '==', 'published'), limit(250));
            onSnapshot(fallbackQ, (snap) => {
                const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (b.resultDate || b.date || b.createdAt || '').localeCompare(a.resultDate || a.date || a.createdAt || ''));
                setWinners(list);
                setLoading(false);
            }, () => setLoading(false));
        });

        // 2. Also load published competitions with full contenders snapshot
        const compQ = query(collection(db, 'competitions'), where('winnerPublished', '==', true), limit(100));
        const unsubComp = onSnapshot(compQ, (snap) => {
            const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setCompetitions(list);
        });

        return () => { unsub(); unsubComp(); };
    }, []);

    // Summary Statistics
    const stats = useMemo(() => {
        if (!winners.length) {
            return { totalCompetitions: 0, totalWinners: 0, bestWpm: 0, highestScore: 0, totalPrizes: 0 };
        }
        const compIds = new Set(winners.map(w => w.competitionId || w.competitionTitle || w.batchName));
        const bestWpm = Math.max(...winners.map(w => Number(w.wpm) || 0), 0);
        const highestScore = Math.max(...winners.map(w => Number(w.score) || 0), 0);
        const totalPrizes = winners.reduce((acc, curr) => acc + (Number(curr.prize) || 0), 0);

        return {
            totalCompetitions: compIds.size,
            totalWinners: winners.length,
            bestWpm,
            highestScore,
            totalPrizes,
        };
    }, [winners]);

    // Available Years
    const availableYears = useMemo(() => {
        const years = new Set(winners.map(w => {
            const dateStr = w.resultDate || w.date || w.createdAt;
            return dateStr ? new Date(dateStr).getFullYear().toString() : '2026';
        }));
        return ['All', ...Array.from(years)];
    }, [winners]);

    // Filtered list
    const filteredWinners = useMemo(() => {
        return winners.filter(w => {
            const studentName = (w.studentNameSnapshot || w.studentName || w.name || '').toLowerCase();
            const compTitle = (w.competitionTitle || w.batchName || '').toLowerCase();
            const matchesSearch = studentName.includes(search.toLowerCase()) || compTitle.includes(search.toLowerCase());

            const matchesDiff = filterDifficulty === 'All' || (w.difficulty || 'Medium') === filterDifficulty;
            const matchesRank = filterRank === 'All' || String(w.rank || 1) === filterRank;

            const dateStr = w.resultDate || w.date || w.createdAt;
            const itemYear = dateStr ? new Date(dateStr).getFullYear().toString() : '2026';
            const matchesYear = filterYear === 'All' || itemYear === filterYear;

            return matchesSearch && matchesDiff && matchesRank && matchesYear;
        });
    }, [winners, search, filterDifficulty, filterRank, filterYear]);

    // Group winners by competition
    const groupedByComp = useMemo(() => {
        const map = new Map();
        filteredWinners.forEach(w => {
            const key = w.competitionId || w.competitionTitle || 'Championship';
            if (!map.has(key)) {
                const compDoc = competitions.find(c => c.id === w.competitionId);
                map.set(key, {
                    competitionId: w.competitionId,
                    title: w.competitionTitle || compDoc?.title || 'Typing Championship',
                    date: w.resultDate || w.date || compDoc?.date || w.createdAt,
                    difficulty: w.difficulty || compDoc?.difficulty || 'Medium',
                    payoutDate: w.payoutDate || compDoc?.payoutDate || null,
                    allContenders: w.allContendersSnapshot || compDoc?.allContendersSnapshot || [],
                    winners: [],
                });
            }
            map.get(key).winners.push(w);
        });

        // Sort winners within each comp by rank
        map.forEach(comp => {
            comp.winners.sort((a, b) => (a.rank || 1) - (b.rank || 1));
        });

        return Array.from(map.values());
    }, [filteredWinners, competitions]);

    // Open More Details Modal
    const handleOpenMoreDetails = (comp) => {
        // If allContenders is empty, fallback to the winners list
        const contenders = (comp.allContenders && comp.allContenders.length > 0)
            ? comp.allContenders
            : comp.winners;

        setSelectedCompDetails({
            ...comp,
            contenders,
        });
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1200px' }}>
            <Seo
                title="Champions Hall of Fame | Z Typers"
                description="Explore verified champions, tournament winners, prize distributions, and real-time rankings on Z Typers."
                canonicalUrl="/winners"
            />

            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '36px' }}>
                <span style={{ fontSize: '50px' }}>🏆</span>
                <h1 className="page-title" style={{ fontSize: '32px', marginBottom: '8px' }}>Hall of Fame & Champions</h1>
                <p className="page-subtitle" style={{ fontSize: '15px' }}>
                    Celebrating top speed typing champions, official tournament winners, and verified prize disbursements
                </p>
            </div>

            {/* Stats Overview */}
            <div className="grid-4" style={{ marginBottom: '32px' }}>
                {[
                    { label: 'Published Tournaments', value: stats.totalCompetitions, icon: '🏆', color: 'var(--rank-gold)' },
                    { label: 'Official Winners', value: stats.totalWinners, icon: '🥇', color: 'var(--accent-primary)' },
                    { label: 'Record Velocity', value: `${stats.bestWpm} WPM`, icon: '⚡', color: '#0ea5e9' },
                    { label: 'Total Prize Money', value: `₹${stats.totalPrizes}`, icon: '💰', color: 'var(--accent-success)' },
                ].map((s, i) => (
                    <div key={i} className="glass-card" style={{ padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{ fontSize: '26px' }}>{s.icon}</div>
                        <div>
                            <div style={{ fontFamily: 'var(--font-display)', fontSize: '22px', fontWeight: 900, color: s.color }}>{s.value}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>{s.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Filters Bar */}
            <div className="glass-card" style={{ marginBottom: '24px', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
                    <FiSearch style={{ color: 'var(--text-muted)' }} />
                    <input
                        type="text"
                        className="input"
                        placeholder="Search winner by student name or tournament title..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        style={{ border: 'none', background: 'transparent' }}
                    />
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <select className="input" style={{ width: '130px' }} value={filterRank} onChange={e => setFilterRank(e.target.value)}>
                        <option value="All">All Ranks</option>
                        <option value="1">🥇 1st Place</option>
                        <option value="2">🥈 2nd Place</option>
                        <option value="3">🥉 3rd Place</option>
                    </select>

                    <select className="input" style={{ width: '120px' }} value={filterYear} onChange={e => setFilterYear(e.target.value)}>
                        {availableYears.map(y => (
                            <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Competitions Showcase */}
            {loading ? (
                <div className="glass-card" style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Loading certified championship records...
                </div>
            ) : groupedByComp.length === 0 ? (
                <div className="glass-card" style={{ textAlign: 'center', padding: '64px 20px' }}>
                    <div style={{ fontSize: '56px', marginBottom: '14px' }}>🏆</div>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '22px', marginBottom: '8px' }}>
                        No Published Champions Found
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '440px', margin: '0 auto 24px' }}>
                        When admins publish official tournament winners, their certified records and prize accolades will be celebrated here.
                    </p>
                    <Link to="/events" className="btn btn-primary">
                        View Active Championships
                    </Link>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                    {groupedByComp.map((comp, idx) => {
                        const firstWinner = comp.winners.find(w => w.rank === 1) || comp.winners[0];
                        const totalContendersCount = (comp.allContenders?.length) || comp.winners.length;

                        return (
                            <div key={idx} className="glass-card" style={{ padding: '28px', border: '1px solid rgba(251,191,36,0.35)', position: 'relative' }}>
                                {/* Tournament Title & Payout Info */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', flexWrap: 'wrap', gap: '14px' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <span style={{ fontSize: '24px' }}>🏆</span>
                                            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '22px', margin: 0 }}>
                                                {comp.title}
                                            </h2>
                                        </div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '6px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                            <span>📅 Tournament Date: <strong>{comp.date ? new Date(comp.date).toLocaleDateString() : 'Championship'}</strong></span>
                                            <span>⚡ Level: <strong>{comp.difficulty}</strong></span>
                                            <span>👥 Contenders: <strong>{totalContendersCount} Students</strong></span>
                                        </div>
                                    </div>

                                    {/* Payout Date Badge */}
                                    {comp.payoutDate && (
                                        <div style={{
                                            padding: '8px 16px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)',
                                            borderRadius: 'var(--radius-md)', textAlign: 'right'
                                        }}>
                                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>
                                                📅 Prize Payout Date
                                            </div>
                                            <div style={{ fontSize: '14px', fontWeight: 900, color: 'var(--accent-success)', fontFamily: 'var(--font-mono)' }}>
                                                {new Date(comp.payoutDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* ══════ 1st PLACE CHAMPION SPOTLIGHT CARD ══════ */}
                                {firstWinner && (
                                    <div style={{
                                        padding: '24px', borderRadius: 'var(--radius-xl)',
                                        background: 'linear-gradient(135deg, rgba(251,191,36,0.12) 0%, rgba(124,58,237,0.08) 100%)',
                                        border: '2px solid rgba(251,191,36,0.5)',
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px',
                                        marginBottom: '20px'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
                                            <div style={{ position: 'relative' }}>
                                                <div className="avatar" style={{
                                                    width: '64px', height: '64px', fontSize: '24px', fontWeight: 900,
                                                    border: '3px solid var(--rank-gold)', boxShadow: '0 0 20px rgba(251,191,36,0.4)'
                                                }}>
                                                    {firstWinner.name?.[0] || '👑'}
                                                </div>
                                                <div style={{ position: 'absolute', top: '-10px', right: '-6px', fontSize: '20px' }}>
                                                    👑
                                                </div>
                                            </div>

                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                                    <span style={{
                                                        padding: '2px 10px', borderRadius: 'var(--radius-full)', background: 'var(--rank-gold)',
                                                        color: '#000', fontSize: '11px', fontWeight: 900, letterSpacing: '0.5px'
                                                    }}>
                                                        🥇 1ST PLACE CHAMPION
                                                    </span>
                                                </div>
                                                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '22px', color: 'var(--text-primary)' }}>
                                                    {firstWinner.name || firstWinner.studentNameSnapshot}
                                                </div>
                                                <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                                    Student ID: {firstWinner.studentId || firstWinner.id}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Performance & Prize Box */}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                                            <div style={{
                                                display: 'flex', gap: '16px', padding: '10px 18px', background: 'var(--bg-glass)',
                                                borderRadius: 'var(--radius-lg)', border: '1px solid var(--bg-glass-border)'
                                            }}>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>SPEED</div>
                                                    <div style={{ fontSize: '18px', fontWeight: 900, color: 'var(--accent-primary)', fontFamily: 'var(--font-mono)' }}>
                                                        {firstWinner.wpm} WPM
                                                    </div>
                                                </div>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>ACCURACY</div>
                                                    <div style={{ fontSize: '18px', fontWeight: 900, color: '#10b981', fontFamily: 'var(--font-mono)' }}>
                                                        {firstWinner.accuracy}%
                                                    </div>
                                                </div>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>SCORE</div>
                                                    <div style={{ fontSize: '18px', fontWeight: 900, color: 'var(--rank-gold)', fontFamily: 'var(--font-mono)' }}>
                                                        {firstWinner.score}
                                                    </div>
                                                </div>
                                            </div>

                                            {Number(firstWinner.prize) > 0 && (
                                                <div style={{
                                                    padding: '12px 20px', background: 'rgba(16,185,129,0.15)',
                                                    border: '2px solid #10b981', borderRadius: 'var(--radius-lg)', textAlign: 'center'
                                                }}>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>PRIZE AWARD</div>
                                                    <div style={{ fontSize: '24px', fontWeight: 900, color: '#10b981', fontFamily: 'var(--font-mono)' }}>
                                                        ₹{firstWinner.prize}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Expandable "More Details / View Full Standings" Action Bar */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--bg-glass-border)', paddingTop: '16px', flexWrap: 'wrap', gap: '12px' }}>
                                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                                        {comp.winners.length > 1 && (
                                            <span>
                                                Podium Runners: {comp.winners.slice(1, 3).map(w => `${w.rank === 2 ? '🥈' : '🥉'} ${w.name} (${w.wpm} WPM)`).join(' • ')}
                                            </span>
                                        )}
                                    </div>

                                    <button
                                        onClick={() => handleOpenMoreDetails(comp)}
                                        className="btn btn-primary"
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 20px' }}
                                    >
                                        <FiEye /> View All Member Details & Rankings ({totalContendersCount})
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ════════════════════ MORE DETAILS / ALL CONTENDERS MODAL ════════════════════ */}
            {selectedCompDetails && (
                <div className="modal-overlay" onClick={() => setSelectedCompDetails(null)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{
                        maxWidth: '840px', width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column',
                        background: 'var(--bg-glass)', backdropFilter: 'blur(24px)',
                        border: '1px solid var(--bg-glass-border)', borderRadius: '20px',
                        padding: '28px', boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px' }}>
                            <div>
                                <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '22px', margin: 0 }}>
                                    🏆 {selectedCompDetails.title} — Full Leaderboard
                                </h2>
                                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                                    Official final standings, member stats, and prize disbursement details
                                </p>
                            </div>
                            <button onClick={() => setSelectedCompDetails(null)} className="btn-icon"><FiX size={18} /></button>
                        </div>

                        {/* Tournament Metrics Row */}
                        <div style={{
                            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px',
                            background: 'var(--bg-input)', padding: '14px', borderRadius: 'var(--radius-md)', marginBottom: '18px'
                        }}>
                            <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>TOTAL CONTENDERS</div>
                                <div style={{ fontSize: '16px', fontWeight: 800 }}>{selectedCompDetails.contenders.length} Members</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>AVG VELOCITY</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-primary)' }}>
                                    {selectedCompDetails.contenders.length > 0
                                        ? Math.round(selectedCompDetails.contenders.reduce((s, c) => s + (Number(c.wpm) || 0), 0) / selectedCompDetails.contenders.length)
                                        : 0} WPM
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>TOP SPEED</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: '#0ea5e9' }}>
                                    {selectedCompDetails.contenders.length > 0
                                        ? Math.max(...selectedCompDetails.contenders.map(c => Number(c.wpm) || 0))
                                        : 0} WPM
                                </div>
                            </div>
                            {selectedCompDetails.payoutDate && (
                                <div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>PAYOUT DATE</div>
                                    <div style={{ fontSize: '15px', fontWeight: 900, color: 'var(--accent-success)' }}>
                                        {new Date(selectedCompDetails.payoutDate).toLocaleDateString()}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Contenders Table */}
                        <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--bg-glass-border)', borderRadius: 'var(--radius-md)' }}>
                            <table className="data-table" style={{ fontSize: '13px' }}>
                                <thead>
                                    <tr>
                                        <th style={{ width: '60px' }}>Rank</th>
                                        <th>Participant</th>
                                        <th>Speed</th>
                                        <th>Accuracy</th>
                                        <th>Score</th>
                                        <th>Prize</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedCompDetails.contenders.map((c, i) => {
                                        const rank = c.rank || i + 1;
                                        const isFirst = rank === 1;
                                        const isSecond = rank === 2;
                                        const isThird = rank === 3;

                                        return (
                                            <tr key={i} style={{ background: isFirst ? 'rgba(251,191,36,0.08)' : undefined }}>
                                                <td style={{ fontWeight: 900, fontFamily: 'var(--font-mono)' }}>
                                                    {isFirst ? '🥇 #1' : isSecond ? '🥈 #2' : isThird ? '🥉 #3' : `#${rank}`}
                                                </td>
                                                <td>
                                                    <div style={{ fontWeight: 700 }}>{c.name || c.studentNameSnapshot}</div>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                                        {c.studentId || c.id || '—'}
                                                    </div>
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                                    {c.wpm} WPM
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)' }}>
                                                    {c.accuracy}%
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--rank-gold)' }}>
                                                    {c.score}
                                                </td>
                                                <td>
                                                    {Number(c.prize) > 0 ? (
                                                        <span style={{
                                                            padding: '2px 8px', borderRadius: 'var(--radius-full)',
                                                            background: 'rgba(16,185,129,0.15)', color: '#10b981', fontWeight: 900,
                                                            fontSize: '12px', fontFamily: 'var(--font-mono)'
                                                        }}>
                                                            ₹{c.prize}
                                                        </span>
                                                    ) : (
                                                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>—</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Modal Footer */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
                            <button onClick={() => setSelectedCompDetails(null)} className="btn btn-primary">
                                Close Full Standings
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
