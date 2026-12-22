import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { doc, getDoc, collection, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { formatINR, paiseToRupees, allocatePrizesFromSnapshot } from '../../lib/prizeEngine';
import {
    FiArrowLeft, FiAward, FiUsers, FiDollarSign, FiCalendar, FiClock,
    FiShield, FiCheckCircle, FiPlay, FiList, FiFileText, FiLock
} from 'react-icons/fi';

export default function CompetitionDetail() {
    const { compId } = useParams();
    const navigate = useNavigate();
    const { userData } = useAuth();

    const [competition, setCompetition] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [winners, setWinners] = useState([]);
    const [activeTab, setActiveTab] = useState('overview'); // overview | participants | finance | results | winners | audit
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!compId) return;

        const unsub = onSnapshot(doc(db, 'competitions', compId), (snap) => {
            if (snap.exists()) {
                const compData = snap.data();
                setCompetition({ id: snap.id, ...compData });

                // Load participants
                getDocs(collection(db, 'competitions', compId, 'participants')).then(partSnap => {
                    const rawParts = partSnap.docs.map(d => ({ id: d.id, ...d.data() }))
                        .sort((a, b) => (b.score || 0) - (a.score || 0))
                        .map((p, idx) => ({ ...p, rank: idx + 1 }));

                    if (compData.financialSnapshot) {
                        setParticipants(allocatePrizesFromSnapshot(rawParts, compData.financialSnapshot));
                    } else {
                        setParticipants(rawParts);
                    }
                });

                // Load winners
                getDocs(collection(db, 'winners')).then(winSnap => {
                    const compWinners = winSnap.docs.map(d => ({ id: d.id, ...d.data() }))
                        .filter(w => w.competitionId === compId);
                    setWinners(compWinners);
                });
            }
            setLoading(false);
        });

        return () => unsub();
    }, [compId]);

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading competition details...</div>;
    if (!competition) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Competition not found.</div>;

    const snap = competition.financialSnapshot;
    const prizePool = competition.prize || (snap ? paiseToRupees(snap.prizePoolPaise) : 0);
    const entryFee = snap ? paiseToRupees(snap.entryFeePaise) : (competition.entryFee || 0);
    const grossCollection = snap ? paiseToRupees(snap.grossCollectionPaise) : (participants.length * entryFee);
    const firstPrize = snap?.distributionRules?.[0]?.amountRupees || Math.round(prizePool * 0.5);

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1200px' }}>
            <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ marginBottom: '20px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <FiArrowLeft /> Back to Command Center
            </button>

            {/* Header */}
            <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                            <span style={{
                                padding: '4px 10px', borderRadius: 'var(--radius-full)',
                                background: competition.status === 'active' ? 'rgba(239,68,68,0.15)' : competition.status === 'completed' ? 'rgba(16,185,129,0.15)' : 'rgba(59,130,246,0.15)',
                                color: competition.status === 'active' ? 'var(--accent-danger)' : competition.status === 'completed' ? 'var(--accent-success)' : 'var(--accent-primary)',
                                fontWeight: 800, fontSize: '11px', textTransform: 'uppercase'
                            }}>
                                {competition.status || 'Upcoming'}
                            </span>
                            {snap?.status === 'locked' && (
                                <span style={{ padding: '4px 10px', borderRadius: 'var(--radius-full)', background: 'rgba(16,185,129,0.15)', color: 'var(--accent-success)', fontWeight: 800, fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <FiLock /> Locked Financials
                                </span>
                            )}
                        </div>

                        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 900, margin: 0 }}>
                            🏆 {competition.title}
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 0 0' }}>
                            Date: {competition.date} • Duration: {competition.duration}s • Difficulty: {competition.difficulty || 'Medium'}
                        </p>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                        <Link to={`/admin/prize-calculator/${competition.id}`} className="btn btn-secondary btn-sm">
                            <FiDollarSign /> Edit Finance
                        </Link>
                        <Link to="/admin/winners" className="btn btn-primary btn-sm">
                            <FiAward /> Winner Management
                        </Link>
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--bg-glass-border)', paddingBottom: '12px', marginBottom: '24px', overflowX: 'auto' }}>
                {[
                    { id: 'overview', label: 'Overview' },
                    { id: 'participants', label: `Participants (${participants.length || competition.selectedStudentIds?.length || 0})` },
                    { id: 'finance', label: 'Finance & Prize Pool' },
                    { id: 'results', label: `Results (${participants.length})` },
                    { id: 'winners', label: `Winners (${winners.length})` },
                ].map(t => (
                    <button
                        key={t.id}
                        onClick={() => setActiveTab(t.id)}
                        className={`btn btn-sm ${activeTab === t.id ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ whiteSpace: 'nowrap' }}>
                        {t.label}
                    </button>
                ))}
            </div>

            {/* TAB: OVERVIEW */}
            {activeTab === 'overview' && (
                <div>
                    <div className="grid-4" style={{ marginBottom: '24px' }}>
                        <div className="glass-card" style={{ padding: '18px' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>PARTICIPANTS</div>
                            <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                                {snap?.participantCount || participants.length || competition.selectedStudentIds?.length || 0}
                            </div>
                        </div>

                        <div className="glass-card" style={{ padding: '18px' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>ENTRY FEE</div>
                            <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)', marginTop: '4px' }}>
                                ₹{entryFee}
                            </div>
                        </div>

                        <div className="glass-card" style={{ padding: '18px' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>GROSS COLLECTION</div>
                            <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#38bdf8', marginTop: '4px' }}>
                                ₹{grossCollection}
                            </div>
                        </div>

                        <div className="glass-card" style={{ padding: '18px' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>PRIZE POOL</div>
                            <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-success)', marginTop: '4px' }}>
                                ₹{prizePool}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB: FINANCE */}
            {activeTab === 'finance' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px', marginBottom: '18px' }}>
                        Authorized Financial Snapshot
                    </h3>

                    {snap ? (
                        <div>
                            <div className="grid-3" style={{ gap: '14px', marginBottom: '20px' }}>
                                <div style={{ padding: '14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>GROSS COLLECTION</div>
                                    <div style={{ fontSize: '20px', fontWeight: 800, marginTop: '2px' }}>{formatINR(snap.grossCollectionPaise)}</div>
                                </div>
                                <div style={{ padding: '14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>PLATFORM FEE</div>
                                    <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-warning)', marginTop: '2px' }}>− {formatINR(snap.platformFeePaise)}</div>
                                </div>
                                <div style={{ padding: '14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>NET PRIZE POOL</div>
                                    <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-success)', marginTop: '2px' }}>{formatINR(snap.prizePoolPaise)}</div>
                                </div>
                            </div>

                            <h4 style={{ fontWeight: 800, fontSize: '15px', marginBottom: '10px' }}>Rank Prize Distribution Matrix</h4>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Position</th>
                                        <th>Percentage</th>
                                        <th>Prize Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {snap.distributionRules?.map((d, i) => (
                                        <tr key={i}>
                                            <td style={{ fontWeight: 700 }}>{d.position}</td>
                                            <td>{d.percentage}%</td>
                                            <td style={{ fontWeight: 800, color: 'var(--accent-success)', fontFamily: 'var(--font-mono)' }}>
                                                {formatINR(d.amountPaise)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            No financial snapshot locked for this tournament yet.
                        </div>
                    )}
                </div>
            )}

            {/* TAB: RESULTS */}
            {activeTab === 'results' && (
                <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--bg-glass-border)' }}>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '16px' }}>Final Rankings & Prize Allocation</h3>
                    </div>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Rank</th>
                                <th>Name</th>
                                <th>Speed</th>
                                <th>Accuracy</th>
                                <th>Score</th>
                                <th>Prize</th>
                            </tr>
                        </thead>
                        <tbody>
                            {participants.map(p => (
                                <tr key={p.id}>
                                    <td style={{ fontWeight: 800 }}>{p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : `#${p.rank}`}</td>
                                    <td style={{ fontWeight: 700 }}>{p.name}</td>
                                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>{p.wpm} WPM</td>
                                    <td style={{ fontFamily: 'var(--font-mono)' }}>{p.accuracy}%</td>
                                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--rank-gold)' }}>{p.score}</td>
                                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: p.prize > 0 ? 'var(--accent-success)' : 'var(--text-muted)' }}>
                                        {p.prize > 0 ? `₹${p.prize}` : '₹0'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* TAB: WINNERS */}
            {activeTab === 'winners' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px', marginBottom: '16px' }}>
                        Official Hall of Fame Champions ({winners.length})
                    </h3>
                    {winners.length === 0 ? (
                        <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            No winners officially selected or published yet.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {winners.map(w => (
                                <div key={w.id} style={{
                                    padding: '14px 18px', borderRadius: 'var(--radius-md)', background: 'var(--bg-input)',
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div>
                                        <div style={{ fontWeight: 800, fontSize: '15px' }}>
                                            {w.rank === 1 ? '🥇' : w.rank === 2 ? '🥈' : '🥉'} {w.name || w.studentNameSnapshot}
                                        </div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                                            Cert: <strong>{w.certificateId}</strong> • Status: <strong>{w.winnerStatus}</strong>
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: 900, color: 'var(--accent-success)', fontSize: '16px', fontFamily: 'var(--font-mono)' }}>
                                        ₹{w.prize}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* TAB: PARTICIPANTS */}
            {activeTab === 'participants' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px', marginBottom: '16px' }}>
                        Targeted Participants
                    </h3>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        Total selected students for this tournament: <strong>{participants.length || competition.selectedStudentIds?.length || 0}</strong>
                    </p>
                </div>
            )}
        </div>
    );
}
