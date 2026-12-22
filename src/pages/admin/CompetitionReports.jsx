import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { FiArrowLeft, FiPrinter, FiDownload, FiAward, FiUsers, FiClock, FiFileText } from 'react-icons/fi';

export default function CompetitionReports() {
    const navigate = useNavigate();
    const { userData, institute } = useAuth();
    const [competitions, setCompetitions] = useState([]);
    const [selectedCompId, setSelectedCompId] = useState('');
    const [participants, setParticipants] = useState([]);
    const [loading, setLoading] = useState(true);
    const [reportLoading, setReportLoading] = useState(false);

    const instituteId = userData?.instituteId || '';

    useEffect(() => {
        if (!instituteId) { setLoading(false); return; }

        const loadComps = async () => {
            try {
                const q = query(
                    collection(db, 'competitions'),
                    where('instituteId', '==', instituteId),
                    limit(50)
                );
                const snap = await getDocs(q);
                const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                setCompetitions(list);
                if (list.length > 0) {
                    setSelectedCompId(list[0].id);
                }
            } catch (err) {
                console.error('Error fetching competitions for report:', err);
            } finally {
                setLoading(false);
            }
        };

        loadComps();
    }, [instituteId]);

    // Load participants for selected competition
    useEffect(() => {
        if (!selectedCompId) return;

        const loadReportData = async () => {
            setReportLoading(true);
            try {
                const snap = await getDocs(collection(db, 'competitions', selectedCompId, 'participants'));
                const partList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                partList.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
                setParticipants(partList);
            } catch (err) {
                console.error('Error loading participants report:', err);
            } finally {
                setReportLoading(false);
            }
        };

        loadReportData();
    }, [selectedCompId]);

    const currentComp = competitions.find(c => c.id === selectedCompId);

    const handlePrint = () => {
        window.print();
    };

    const handleExportCSV = () => {
        if (participants.length === 0) return;
        const header = ['Rank', 'Name', 'Student ID', 'WPM', 'Accuracy (%)', 'Score', 'Status'];
        const rows = participants.map((p, i) => [
            p.rank || i + 1,
            p.name || p.studentName || 'Student',
            p.studentId || p.id,
            p.wpm || 0,
            p.accuracy || 100,
            p.score || 0,
            p.disqualified ? 'Disqualified' : 'Verified'
        ]);
        const csv = [header, ...rows].map(r => r.join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Competition_Report_${currentComp?.title || 'Tournament'}.csv`;
        a.click();
    };

    const totalParticipants = participants.length;
    const avgWpm = totalParticipants > 0 ? Math.round(participants.reduce((acc, curr) => acc + (Number(curr.wpm) || 0), 0) / totalParticipants) : 0;
    const avgAccuracy = totalParticipants > 0 ? Math.round((participants.reduce((acc, curr) => acc + (Number(curr.accuracy) || 100), 0) / totalParticipants) * 10) / 10 : 100;
    const topPerformer = participants[0];

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1100px' }}>
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <FiArrowLeft /> Back to Dashboard
                </button>

                <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={handleExportCSV} disabled={participants.length === 0} className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <FiDownload /> Export CSV
                    </button>
                    <button onClick={handlePrint} disabled={participants.length === 0} className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <FiPrinter /> Print / Save as PDF
                    </button>
                </div>
            </div>

            {/* Competition Selector Bar */}
            <div className="glass-card no-print" style={{ marginBottom: '20px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <label style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-secondary)' }}>Select Competition Report:</label>
                <select
                    className="input"
                    style={{ maxWidth: '320px', padding: '8px 12px', fontSize: '13px' }}
                    value={selectedCompId}
                    onChange={e => setSelectedCompId(e.target.value)}
                >
                    {competitions.map(c => (
                        <option key={c.id} value={c.id}>
                            {c.title || c.batchName || 'Tournament'} ({c.status || 'ended'})
                        </option>
                    ))}
                </select>
            </div>

            {/* Printable Report Canvas */}
            <div className="glass-card printable-card" style={{ padding: '30px', background: '#fff', color: '#0f172a', border: '1px solid #e2e8f0' }}>
                {/* Official Institute Header */}
                <div style={{ borderBottom: '2px solid #0f172a', paddingBottom: '16px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                            {institute?.name || 'Z Typers Academy'}
                        </h1>
                        <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                            Official Competition Verification & Performance Report
                        </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>DATE GENERATED</div>
                        <div style={{ fontSize: '13px', fontWeight: 800 }}>{new Date().toLocaleDateString()}</div>
                    </div>
                </div>

                {/* Tournament Metadata Summary */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '24px' }}>
                    <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>EVENT TITLE</div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>{currentComp?.title || 'Tournament'}</div>
                    </div>
                    <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>PARTICIPANTS</div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>{totalParticipants} Typers</div>
                    </div>
                    <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>AVERAGE SPEED</div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#2563eb' }}>{avgWpm} WPM</div>
                    </div>
                    <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>AVERAGE ACCURACY</div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#16a34a' }}>{avgAccuracy}%</div>
                    </div>
                </div>

                {/* Top 3 Champions Highlight Box */}
                {topPerformer && (
                    <div style={{ padding: '16px', background: '#fef3c7', borderRadius: '8px', border: '1px solid #fde68a', marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ fontSize: '32px' }}>🏆</div>
                            <div>
                                <div style={{ fontSize: '12px', fontWeight: 800, color: '#b45309' }}>1ST PLACE CHAMPION</div>
                                <div style={{ fontSize: '18px', fontWeight: 800, color: '#78350f' }}>{topPerformer.name || topPerformer.studentName}</div>
                            </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '18px', fontWeight: 800, color: '#78350f' }}>{topPerformer.wpm} WPM</div>
                            <div style={{ fontSize: '12px', color: '#b45309' }}>Score: {topPerformer.score} • {topPerformer.accuracy}% Acc</div>
                        </div>
                    </div>
                )}

                {/* Full Rankings Table */}
                <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px', color: '#0f172a' }}>
                    Certified Participant Standings
                </h3>

                {reportLoading ? (
                    <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>Generating report table...</div>
                ) : participants.length === 0 ? (
                    <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>No participant records found for this tournament.</div>
                ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                        <thead>
                            <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                                <th style={{ padding: '8px', textAlign: 'left' }}>Rank</th>
                                <th style={{ padding: '8px', textAlign: 'left' }}>Participant Name</th>
                                <th style={{ padding: '8px', textAlign: 'left' }}>Student ID</th>
                                <th style={{ padding: '8px', textAlign: 'right' }}>WPM</th>
                                <th style={{ padding: '8px', textAlign: 'right' }}>Accuracy</th>
                                <th style={{ padding: '8px', textAlign: 'right' }}>Final Score</th>
                                <th style={{ padding: '8px', textAlign: 'center' }}>Result</th>
                            </tr>
                        </thead>
                        <tbody>
                            {participants.map((p, i) => (
                                <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                    <td style={{ padding: '8px', fontWeight: 800 }}>#{p.rank || i + 1}</td>
                                    <td style={{ padding: '8px', fontWeight: 700 }}>{p.name || p.studentName}</td>
                                    <td style={{ padding: '8px', color: '#64748b' }}>{p.studentId || p.id}</td>
                                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 800, color: '#2563eb' }}>{p.wpm || 0}</td>
                                    <td style={{ padding: '8px', textAlign: 'right' }}>{p.accuracy || 100}%</td>
                                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 800 }}>{p.score || 0}</td>
                                    <td style={{ padding: '8px', textAlign: 'center' }}>
                                        {p.disqualified ? (
                                            <span style={{ color: '#dc2626', fontWeight: 700 }}>Disqualified</span>
                                        ) : (
                                            <span style={{ color: '#16a34a', fontWeight: 700 }}>✓ Verified</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
