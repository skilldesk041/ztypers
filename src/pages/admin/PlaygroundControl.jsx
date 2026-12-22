import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { doc, setDoc, onSnapshot, collection, getDocs, deleteDoc, addDoc, updateDoc, writeBatch, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { getRandomParagraph, getShuffledParagraph, PARAGRAPH_CATEGORIES, PARAGRAPH_LENGTHS, countWords } from '../../constants/theme';
import { calculateAuthoritativeTimer, isParticipantStale } from '../../lib/serverTimer';
import { FiArrowLeft, FiPlay, FiSquare, FiClock, FiDelete, FiFileText, FiUsers, FiRefreshCw, FiAward, FiRadio, FiDollarSign, FiCheck, FiX, FiLock, FiUnlock, FiPlus, FiMinus, FiZap, FiShuffle } from 'react-icons/fi';

export default function PlaygroundControl() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { userData } = useAuth();
    const [settings, setSettings] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [batches, setBatches] = useState([]);
    const [students, setStudents] = useState([]);
    const [form, setForm] = useState({
        paragraph: '',
        duration: 60,
        countdownSeconds: 10,
        backspaceEnabled: true,
        difficulty: 'medium',
        prize: 0,
        batchId: searchParams.get('batch') || '',
    });
    const [selectedLength, setSelectedLength] = useState('any');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [selectedStudentIds, setSelectedStudentIds] = useState([]);
    const [showStudentPicker, setShowStudentPicker] = useState(false);
    const [frozenIds, setFrozenIds] = useState(new Set()); // frozen participants
    const [leaderboardFrozen, setLeaderboardFrozen] = useState(false);
    const [adminTimeLeft, setAdminTimeLeft] = useState(0);
    const [selectedAuditParticipant, setSelectedAuditParticipant] = useState(null);
    const [reviewLoading, setReviewLoading] = useState(false);
    const [studentPickerSearch, setStudentPickerSearch] = useState('');
    const [winnerDeclareMode, setWinnerDeclareMode] = useState(false);
    const [payoutDate, setPayoutDate] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    const [declareProcessing, setDeclareProcessing] = useState(false);
    const [declareMsg, setDeclareMsg] = useState('');

    const instituteId = userData?.instituteId || '';

    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'settings', 'playground'), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                setSettings(data);
                // Keep form aligned with active competition if ongoing
                if (data.status === 'active' || data.status === 'countdown') {
                    setForm(prev => ({
                        ...prev,
                        paragraph: data.paragraph || prev.paragraph,
                        duration: data.duration || prev.duration,
                        difficulty: data.difficulty || prev.difficulty,
                        prize: data.prize || prev.prize,
                        batchId: data.batchId || prev.batchId,
                    }));
                }
            }
        });
        return () => unsub();
    }, []);

    // Authoritative competition timer for Admin (resilient to tab reload or closure)
    useEffect(() => {
        if (settings?.status !== 'active' || !settings?.startedAt) {
            setAdminTimeLeft(0);
            return;
        }

        const updateTime = () => {
            const { timeLeft: rem } = calculateAuthoritativeTimer(settings.startedAt, settings.duration);
            setAdminTimeLeft(rem);
        };

        updateTime();
        const interval = setInterval(updateTime, 250);
        return () => clearInterval(interval);
    }, [settings?.status, settings?.startedAt, settings?.duration]);

    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'playground_participants'), (snap) => {
            const parts = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.score || 0) - (a.score || 0))
                .map((p, i) => ({ ...p, rank: i + 1 }));
            setParticipants(parts);
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!instituteId) return;
        const q1 = query(collection(db, 'batches'), where('instituteId', '==', instituteId));
        const unsub1 = onSnapshot(q1, (snap) => {
            setBatches(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        const q2 = query(collection(db, 'students'), where('instituteId', '==', instituteId));
        const unsub2 = onSnapshot(q2, (snap) => {
            setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        return () => { unsub1(); unsub2(); };
    }, [instituteId]);

    // Auto-select students when batch changes
    useEffect(() => {
        if (form.batchId) {
            const batch = batches.find(b => b.id === form.batchId);
            if (batch?.studentIds) {
                setSelectedStudentIds(batch.studentIds);
            }
        } else {
            setSelectedStudentIds(students.map(s => s.id));
        }
    }, [form.batchId, batches, students]);

    const updateSettings = async (data) => {
        try {
            await setDoc(doc(db, 'settings', 'playground'), data, { merge: true });
        } catch (err) {
            console.error('Error:', err);
            alert('Error updating settings');
        }
    };

    const setWaiting = async () => {
        const para = form.paragraph || getShuffledParagraph({ difficulty: form.difficulty, length: selectedLength, category: selectedCategory });
        await updateSettings({
            ...form,
            paragraph: para,
            status: 'waiting',
            selectedStudentIds,
            updatedAt: new Date().toISOString(),
        });
    };

    const clearPreviousParticipants = async () => {
        try {
            const snap = await getDocs(collection(db, 'playground_participants'));
            if (snap.docs.length > 0) {
                const batch = writeBatch(db);
                snap.docs.forEach(d => batch.delete(d.ref));
                await batch.commit();
            }
        } catch (e) {
            console.warn('Error clearing previous participants:', e);
        }
    };

    const startCountdown = async () => {
        await clearPreviousParticipants();
        const para = form.paragraph || getShuffledParagraph({ difficulty: form.difficulty, length: selectedLength, category: selectedCategory });
        await updateSettings({
            ...form,
            paragraph: para,
            status: 'countdown',
            selectedStudentIds,
            countdownSeconds: form.countdownSeconds,
        });
        setTimeout(async () => {
            await updateSettings({ status: 'active', startedAt: new Date().toISOString() });
        }, (form.countdownSeconds || 10) * 1000);
    };

    const startNow = async () => {
        await clearPreviousParticipants();
        const para = form.paragraph || getShuffledParagraph({ difficulty: form.difficulty, length: selectedLength, category: selectedCategory });
        await updateSettings({
            ...form,
            paragraph: para,
            status: 'active',
            selectedStudentIds,
            startedAt: new Date().toISOString(),
            countdownSeconds: 3,
        });
    };

    const stopCompetition = async () => {
        await updateSettings({ status: 'ended', endedAt: new Date().toISOString() });
        // Save to competition_history for batch history
        try {
            const selectedBatch = batches.find(b => b.id === form.batchId);
            await addDoc(collection(db, 'competition_history'), {
                batchId: form.batchId || '',
                batchName: selectedBatch?.name || 'No Batch',
                duration: form.duration || 60,
                difficulty: form.difficulty || 'medium',
                prize: form.prize || 0,
                instituteId,
                participants: participants.map(p => ({
                    id: p.id,
                    studentId: p.studentId || p.id,
                    name: p.name,
                    wpm: p.wpm || 0,
                    accuracy: p.accuracy || 0,
                    score: p.score || 0,
                    mistakes: p.mistakes || 0,
                    backspaceCount: p.backspaceCount || 0,
                    finished: p.finished || false,
                    wpmHistory: p.wpmHistory || [],
                    accuracyHistory: p.accuracyHistory || [],
                    peakWpm: p.peakWpm || Math.max(0, ...(p.wpmHistory || []).map(h => h.wpm || 0)),
                })),
                endedAt: new Date().toISOString(),
                winnerDeclared: false,
            });
        } catch (err) {
            console.error('Error saving competition history:', err);
        }
        // Show winner declaration panel
        setWinnerDeclareMode(true);
    };

    // Declare Winners with certificates, payout date, and publish to Hall of Fame
    const declareWinners = async () => {
        if (participants.length === 0) {
            setDeclareMsg('❌ No participants to declare winners from.');
            return;
        }
        setDeclareProcessing(true);
        setDeclareMsg('');
        try {
            const sorted = [...participants].sort((a, b) => (b.score || 0) - (a.score || 0));
            const allContendersSnapshot = sorted.map((p, i) => ({
                rank: i + 1,
                name: p.name,
                studentId: p.studentId || p.id,
                wpm: p.wpm || 0,
                accuracy: p.accuracy || 0,
                score: p.score || 0,
                mistakes: p.mistakes || 0,
                backspaceCount: p.backspaceCount || 0,
                finished: p.finished || false,
                prize: i < 3 ? Math.round((form.prize || 0) * [0.5, 0.3, 0.2][i]) : 0,
            }));

            const selectedBatch = batches.find(b => b.id === form.batchId);
            const compTitle = `Live Competition – ${selectedBatch?.name || 'Open'} – ${new Date().toLocaleDateString('en-IN')}`;

            // Create winner docs for top 3 (or fewer)
            const podiumCount = Math.min(3, sorted.length);
            for (let i = 0; i < podiumCount; i++) {
                const p = sorted[i];
                const prizeAmount = allContendersSnapshot[i]?.prize || 0;
                const certId = `ZT-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

                await addDoc(collection(db, 'winners'), {
                    competitionTitle: compTitle,
                    name: p.name,
                    studentId: p.studentId || p.id,
                    studentNameSnapshot: p.name,
                    rank: i + 1,
                    wpm: p.wpm || 0,
                    accuracy: p.accuracy || 0,
                    score: p.score || 0,
                    mistakes: p.mistakes || 0,
                    prize: prizeAmount,
                    paymentStatus: 'pending',
                    certificateId: certId,
                    certificateStatus: 'issued',
                    winnerStatus: 'published',
                    winnerPublished: true,
                    payoutDate: payoutDate,
                    difficulty: form.difficulty || 'medium',
                    duration: form.duration || 60,
                    batchId: form.batchId || '',
                    batchName: selectedBatch?.name || '',
                    totalParticipants: participants.length,
                    instituteId,
                    date: new Date().toISOString(),
                    publishedAt: new Date().toISOString(),
                    allContendersSnapshot,
                    runnerUp: sorted[1] ? { name: sorted[1].name, wpm: sorted[1].wpm, score: sorted[1].score } : null,
                    thirdPlace: sorted[2] ? { name: sorted[2].name, wpm: sorted[2].wpm, score: sorted[2].score } : null,
                });
            }

            setDeclareMsg(`✅ Winners declared! Top ${podiumCount} champions published to Hall of Fame.`);
        } catch (err) {
            console.error('Error declaring winners:', err);
            setDeclareMsg('❌ Error declaring winners: ' + err.message);
        }
        setDeclareProcessing(false);
    };

    const resetPlayground = async () => {
        const snap = await getDocs(collection(db, 'playground_participants'));
        if (snap.docs.length > 0) {
            const batch = writeBatch(db);
            snap.docs.forEach(d => batch.delete(d.ref));
            await batch.commit();
        }
        await updateSettings({
            status: 'waiting', paragraph: '', duration: 60, countdownSeconds: 10,
            backspaceEnabled: true, difficulty: 'medium', prize: 0, batchId: '', selectedStudentIds: [],
        });
        setForm({ paragraph: '', duration: 60, countdownSeconds: 10, backspaceEnabled: true, difficulty: 'medium', prize: 0, batchId: '' });
        setSelectedStudentIds([]);
    };

    const shuffleParagraph = (customDiff, customLen, customCat) => {
        const diff = customDiff || form.difficulty;
        const len = customLen !== undefined ? customLen : selectedLength;
        const cat = customCat !== undefined ? customCat : selectedCategory;
        const newPara = getShuffledParagraph({
            difficulty: diff,
            length: len,
            category: cat,
            excludeText: form.paragraph,
        });
        setForm(prev => ({ ...prev, paragraph: newPara, difficulty: diff }));
    };

    const randomParagraph = () => shuffleParagraph();

    const toggleStudentSelection = (sid) => {
        setSelectedStudentIds(prev =>
            prev.includes(sid) ? prev.filter(s => s !== sid) : [...prev, sid]
        );
    };

    // ── Competition controls ──
    const adjustScore = async (participantId, delta) => {
        const p = participants.find(p => p.id === participantId);
        if (!p) return;
        const newScore = Math.max(0, (p.score || 0) + delta);
        try {
            await updateDoc(doc(db, 'playground_participants', participantId), { score: newScore });
        } catch (err) { alert('Error: ' + err.message); }
    };

    const toggleFreezeParticipant = (pid) => {
        setFrozenIds(prev => {
            const next = new Set(prev);
            if (next.has(pid)) next.delete(pid); else next.add(pid);
            return next;
        });
    };

    const resetLeaderboard = async () => {
        if (!window.confirm('Reset ALL scores to 0? Participants stay in the room.')) return;
        for (const p of participants) {
            try { await updateDoc(doc(db, 'playground_participants', p.id), { score: 0, wpm: 0, accuracy: 0, mistakes: 0, backspaceCount: 0, finished: false }); }
            catch (err) { console.error(err); }
        }
    };
    const handleReviewAction = async (decision) => {
        if (!selectedAuditParticipant) return;
        setReviewLoading(true);
        try {
            const reviewFn = httpsCallable(functions, 'reviewParticipantAntiCheat');
            await reviewFn({
                participantId: selectedAuditParticipant.id,
                decision,
                reviewNote: `Admin ${userData?.email || 'admin'} marked ${decision}`,
            });
            setSelectedAuditParticipant(null);
        } catch (err) {
            console.error('Error reviewing participant:', err);
            alert(`Review action failed: ${err.message}`);
        } finally {
            setReviewLoading(false);
        }
    };

    const isActive = settings?.status === 'active';
    const isCountdown = settings?.status === 'countdown';
    const batchStudents = form.batchId ? students.filter(s => (batches.find(b => b.id === form.batchId)?.studentIds || []).includes(s.id)) : students;
    const filteredBatchStudents = batchStudents.filter(s => {
        const q = (studentPickerSearch || '').toLowerCase().trim();
        if (!q) return true;
        return (s.name || '').toLowerCase().includes(q) ||
               (s.studentId || s.id || '').toLowerCase().includes(q) ||
               (s.phone || '').toLowerCase().includes(q);
    });
    const visibleParticipants = leaderboardFrozen ? participants : participants.filter(p => !frozenIds.has(p.id));

    return (
        <div className="page-container fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
                <button onClick={() => navigate('/admin')} className="btn btn-secondary">
                    <FiArrowLeft /> Back
                </button>
                <button onClick={() => navigate('/admin/winners')} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FiAward /> Winner Manager
                </button>
            </div>

            <div className="page-header">
                <h1 className="page-title">🎮 Playground Control</h1>
                <p className="page-subtitle">Set up and control live typing for all students</p>
            </div>

            {/* Status */}
            <div className="glass-card" style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
                    <span style={{
                        padding: '6px 16px', borderRadius: 'var(--radius-full)', fontWeight: 700, fontSize: '13px',
                        background: isActive ? 'rgba(5,150,105,0.15)' : isCountdown ? 'rgba(245,158,11,0.15)' : 'rgba(107,114,128,0.15)',
                        color: isActive ? 'var(--accent-success)' : isCountdown ? 'var(--accent-warning)' : 'var(--text-muted)',
                        border: `1px solid ${isActive ? 'rgba(5,150,105,0.3)' : isCountdown ? 'rgba(245,158,11,0.3)' : 'rgba(107,114,128,0.3)'}`,
                    }}>
                        {isActive ? '🔴 LIVE' : isCountdown ? '⏳ COUNTDOWN' : '⏸ WAITING'}
                    </span>
                    {isActive && (
                        <span style={{ fontSize: '14px', fontWeight: 700, color: adminTimeLeft <= 10 ? '#ef4444' : 'var(--accent-primary)', fontFamily: 'var(--font-mono)' }}>
                            ⏱ Remaining: {adminTimeLeft}s
                        </span>
                    )}
                </div>

                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    {!isActive && !isCountdown && (
                        <>
                            <button onClick={startCountdown} className="btn btn-primary" style={{ padding: '10px 24px' }}>
                                <FiPlay /> Start Countdown ({form.countdownSeconds || 10}s)
                            </button>
                            <button onClick={startNow} className="btn btn-secondary" style={{ padding: '10px 20px' }}>
                                <FiZap /> Start Instantly
                            </button>
                        </>
                    )}
                    {(isActive || isCountdown) && (
                        <button onClick={stopCompetition} className="btn btn-danger" style={{ padding: '10px 24px' }}>
                            <FiSquare /> Stop Competition
                        </button>
                    )}
                    <button onClick={resetPlayground} className="btn btn-secondary">
                        <FiRefreshCw /> Reset All
                    </button>
                </div>
            </div>

            {/* Settings Form */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginBottom: '24px' }}>
                <div className="glass-card">
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, marginBottom: '16px' }}>⚙️ Competition Settings</h3>

                    {/* Batch filter */}
                    <div className="form-group">
                        <label className="input-label">👥 Select Batch</label>
                        <select className="input" value={form.batchId} onChange={e => {
                            setForm({ ...form, batchId: e.target.value });
                            setSelectedStudentIds([]);
                        }}>
                            <option value="">All Students (No batch filter)</option>
                            {batches.map(b => (
                                <option key={b.id} value={b.id}>{b.name} ({b.studentIds?.length || 0} students)</option>
                            ))}
                        </select>
                    </div>

                    {/* Student picker */}
                    <div className="form-group">
                        <button type="button" onClick={() => setShowStudentPicker(!showStudentPicker)} className="btn btn-sm btn-secondary" style={{ width: '100%', marginBottom: '8px' }}>
                            <FiUsers /> {selectedStudentIds.length === 0 ? 'All Students in Batch' : `${selectedStudentIds.length} Students Selected`}
                        </button>
                        {showStudentPicker && (
                            <div style={{ maxHeight: '220px', overflow: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--bg-glass-border)', padding: '8px' }}>
                                <input
                                    type="text"
                                    placeholder="Search by name or ID..."
                                    value={studentPickerSearch}
                                    onChange={e => setStudentPickerSearch(e.target.value)}
                                    className="input"
                                    style={{ padding: '5px 10px', fontSize: '12px', marginBottom: '8px' }}
                                />
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
                                    <button onClick={() => setSelectedStudentIds(filteredBatchStudents.map(s => s.id))} className="btn btn-sm btn-primary" style={{ fontSize: '11px' }}>Select All</button>
                                    <button onClick={() => setSelectedStudentIds([])} className="btn btn-sm btn-secondary" style={{ fontSize: '11px' }}>Clear</button>
                                </div>
                                {filteredBatchStudents.map(s => (
                                    <label key={s.id} style={{
                                        display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', cursor: 'pointer',
                                        borderRadius: '6px', fontSize: '13px',
                                        background: selectedStudentIds.includes(s.id) ? 'rgba(0,212,255,0.08)' : 'transparent',
                                    }}>
                                        <input type="checkbox" checked={selectedStudentIds.includes(s.id)}
                                            onChange={() => toggleStudentSelection(s.id)} />
                                        <span style={{ fontWeight: 600 }}>{s.name}</span>
                                        <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontFamily: 'var(--font-mono)' }}>{s.studentId || s.id}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Difficulty */}
                    <div className="form-group">
                        <label className="input-label">📚 Difficulty Level</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            {['easy', 'medium', 'hard'].map(d => (
                                <button key={d} onClick={() => setForm({ ...form, difficulty: d })}
                                    className={`btn ${form.difficulty === d ? 'btn-primary' : 'btn-secondary'}`}
                                    style={{ flex: 1, textTransform: 'capitalize', fontSize: '13px' }}>
                                    {d === 'easy' ? '🟢' : d === 'medium' ? '🟡' : '🔴'} {d}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="input-label"><FiClock style={{ marginRight: '4px' }} /> Duration</label>
                        <select className="input" value={form.duration} onChange={e => setForm({ ...form, duration: parseInt(e.target.value) })}>
                            <option value={15}>15 seconds</option>
                            <option value={30}>30 seconds</option>
                            <option value={60}>1 minute</option>
                            <option value={120}>2 minutes</option>
                            <option value={300}>5 minutes</option>
                            <option value={600}>10 minutes</option>
                            <option value={900}>15 minutes</option>
                            <option value={1800}>30 minutes</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="input-label">⏱ Countdown</label>
                        <select className="input" value={form.countdownSeconds} onChange={e => setForm({ ...form, countdownSeconds: parseInt(e.target.value) })}>
                            <option value={3}>3 seconds</option>
                            <option value={5}>5 seconds</option>
                            <option value={10}>10 seconds</option>
                            <option value={15}>15 seconds</option>
                            <option value={30}>30 seconds</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="input-label"><FiDollarSign style={{ marginRight: '4px' }} /> Prize Amount (₹)</label>
                        <input type="number" className="input" placeholder="e.g., 500 (0 = no prize)"
                            value={form.prize} onChange={e => setForm({ ...form, prize: parseInt(e.target.value) || 0 })} />
                    </div>
                    <div className="form-group">
                        <label className="input-label"><FiDelete style={{ marginRight: '4px' }} /> Backspace</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <button className={`toggle-switch ${form.backspaceEnabled ? 'active' : ''}`}
                                onClick={() => setForm({ ...form, backspaceEnabled: !form.backspaceEnabled })}>
                                <div className="toggle-knob" />
                            </button>
                            <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                                {form.backspaceEnabled ? '✅ Allowed' : '❌ Disabled'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="glass-card" style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '17px', margin: 0 }}>
                            📝 Match Paragraph
                        </h3>
                        <button
                            type="button"
                            onClick={() => shuffleParagraph()}
                            className="btn btn-sm btn-primary"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontWeight: 800 }}
                        >
                            <FiShuffle /> 🎲 Shuffle New
                        </button>
                    </div>

                    {/* Topic / Category Filter */}
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
                        <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>Topic:</label>
                        <select
                            className="input"
                            style={{ flex: 1, minWidth: '160px', padding: '6px 10px', fontSize: '12px' }}
                            value={selectedCategory}
                            onChange={e => {
                                const newCat = e.target.value;
                                setSelectedCategory(newCat);
                                shuffleParagraph(undefined, undefined, newCat);
                            }}
                        >
                            {PARAGRAPH_CATEGORIES.map(c => (
                                <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                        </select>
                    </div>

                    {/* Length Range Selector */}
                    <div style={{ marginBottom: '12px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>LENGTH TARGET</div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {PARAGRAPH_LENGTHS.map(l => (
                                <button
                                    key={l.id}
                                    type="button"
                                    onClick={() => {
                                        setSelectedLength(l.id);
                                        shuffleParagraph(undefined, l.id, undefined);
                                    }}
                                    className={`btn btn-sm ${selectedLength === l.id ? 'btn-primary' : 'btn-secondary'}`}
                                    style={{ fontSize: '11px', padding: '4px 10px' }}
                                >
                                    {l.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Paragraph Textarea */}
                    <textarea
                        className="input"
                        value={form.paragraph}
                        onChange={e => setForm({ ...form, paragraph: e.target.value })}
                        placeholder={`Click 🎲 Shuffle New or type a custom paragraph...`}
                        style={{ minHeight: '160px', flex: 1, lineHeight: 1.6, fontSize: '14px', fontFamily: 'var(--font-mono)' }}
                    />

                    {/* Live Word & Character Counter Footer */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
                        <span>
                            📝 <strong>{countWords(form.paragraph)}</strong> words • <strong>{form.paragraph ? form.paragraph.length : 0}</strong> characters
                        </span>
                        <span style={{ fontSize: '11px' }}>
                            {form.paragraph ? `Est. ~${Math.ceil(countWords(form.paragraph) / 45)} min at 45 WPM` : 'Ready to start'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Audit Modal */}
            {selectedAuditParticipant && (
                <div style={{
                    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px'
                }}>
                    <div className="glass-card" style={{ maxWidth: '560px', width: '100%', padding: '28px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '20px' }}>
                                🛡️ Anti-Cheat Security Audit
                            </h3>
                            <button onClick={() => setSelectedAuditParticipant(null)} className="btn btn-sm btn-secondary"><FiX /></button>
                        </div>

                        <div style={{ marginBottom: '16px', display: 'flex', gap: '16px' }}>
                            <div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Student</div>
                                <div style={{ fontWeight: 700 }}>{selectedAuditParticipant.name}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Risk Score</div>
                                <div style={{
                                    fontWeight: 800, fontFamily: 'var(--font-mono)', fontSize: '18px',
                                    color: (selectedAuditParticipant.antiCheatRiskScore || 0) >= 50 ? '#ef4444' : '#10b981'
                                }}>
                                    {selectedAuditParticipant.antiCheatRiskScore || 0}/100 ({selectedAuditParticipant.antiCheatSeverity || 'LOW'})
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Review Status</div>
                                <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                                    {selectedAuditParticipant.reviewStatus || 'auto_cleared'}
                                </div>
                            </div>
                        </div>

                        <div style={{ marginBottom: '20px' }}>
                            <h4 style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>Flagged Events:</h4>
                            {(!selectedAuditParticipant.antiCheatFlags || selectedAuditParticipant.antiCheatFlags.length === 0) ? (
                                <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No behavioral anomalies or flags recorded.</p>
                            ) : (
                                <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {selectedAuditParticipant.antiCheatFlags.map((flag, i) => (
                                        <div key={i} style={{
                                            padding: '8px 12px', borderRadius: '6px', fontSize: '12px',
                                            background: flag.severity === 'CRITICAL' || flag.severity === 'HIGH' ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
                                            border: `1px solid ${flag.severity === 'CRITICAL' || flag.severity === 'HIGH' ? 'rgba(239,68,68,0.3)' : 'rgba(245,158,11,0.3)'}`
                                        }}>
                                            <div style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                                                <span>🚩 {flag.type}</span>
                                                <span style={{ fontSize: '10px' }}>{flag.severity}</span>
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>{flag.details}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                            <button
                                disabled={reviewLoading}
                                onClick={() => handleReviewAction('verified')}
                                className="btn btn-sm btn-primary" style={{ background: 'var(--accent-success)' }}>
                                <FiCheck style={{ marginRight: '4px' }} /> Verify & Clear
                            </button>
                            <button
                                disabled={reviewLoading}
                                onClick={() => handleReviewAction('disqualified')}
                                className="btn btn-sm" style={{ background: '#dc2626', color: '#fff' }}>
                                <FiX style={{ marginRight: '4px' }} /> Disqualify
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Active Students (connected to playground) */}
            <div className="glass-card" style={{ marginBottom: '24px' }}>
                <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'
                }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                        👥 Active Students in Playground
                    </h3>
                    <span style={{
                        padding: '4px 12px', borderRadius: 'var(--radius-full)', fontSize: '12px', fontWeight: 700,
                        background: participants.length > 0 ? 'rgba(5,150,105,0.1)' : 'rgba(107,114,128,0.1)',
                        color: participants.length > 0 ? 'var(--accent-success)' : 'var(--text-muted)',
                        border: `1px solid ${participants.length > 0 ? 'rgba(5,150,105,0.3)' : 'rgba(107,114,128,0.3)'}`,
                    }}>
                        {participants.length} online
                    </span>
                </div>
                {participants.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No students are currently active in the playground.</p>
                ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                        {participants.map((p, i) => (
                            <div key={p.id} style={{
                                display: 'flex', alignItems: 'center', gap: '10px',
                                padding: '8px 16px', borderRadius: 'var(--radius-full)',
                                background: 'var(--bg-input)', border: '1px solid var(--bg-glass-border)',
                            }}>
                                <div style={{
                                    width: '28px', height: '28px', borderRadius: '50%',
                                    background: 'var(--accent-gradient)', display: 'flex',
                                    alignItems: 'center', justifyContent: 'center',
                                    fontSize: '12px', fontWeight: 800, color: '#fff', flexShrink: 0,
                                }}>
                                    {(p.name || '?')[0].toUpperCase()}
                                </div>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{p.name}</div>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{p.studentId || p.id}</div>
                                </div>
                                {p.finished && (
                                    <span style={{ fontSize: '10px', color: 'var(--accent-success)', fontWeight: 700 }}>✅</span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Live Rankings & Anti-Cheat Audit */}
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{
                    padding: '16px 24px', borderBottom: '1px solid var(--bg-glass-border)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                        <FiRadio style={{ marginRight: '8px' }} /> Live Rankings & Security Audit
                        {isActive && <span style={{ fontSize: '12px', color: 'var(--accent-success)', fontWeight: 600, marginLeft: '10px' }}>🔴 Live</span>}
                    </h3>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                            onClick={() => setLeaderboardFrozen(f => !f)}
                            className={`btn btn-sm ${leaderboardFrozen ? 'btn-primary' : 'btn-secondary'}`}
                            title={leaderboardFrozen ? 'Unfreeze leaderboard' : 'Freeze leaderboard display'}>
                            {leaderboardFrozen ? <FiLock size={13} /> : <FiUnlock size={13} />} {leaderboardFrozen ? 'Frozen' : 'Freeze'}
                        </button>
                        <button onClick={resetLeaderboard} className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)' }}>
                            <FiRefreshCw size={13} /> Reset Scores
                        </button>
                    </div>
                </div>
                {participants.length === 0 ? (
                    <div className="empty-state" style={{ padding: '40px' }}>
                        <div className="empty-state-icon">👥</div>
                        <div className="empty-state-title">No participants yet</div>
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr><th>Rank</th><th>Name</th><th>WPM</th><th>Score</th><th>Security</th><th>Actions</th></tr>
                            </thead>
                            <tbody>
                                {participants.map(p => (
                                    <tr key={p.id} style={{ opacity: p.disqualified ? 0.5 : 1 }}>
                                        <td style={{ fontWeight: 800 }}>{p.rank}</td>
                                        <td>{p.name} {p.disqualified && <span style={{ color: '#ef4444' }}>(DQ)</span>}</td>
                                        <td style={{ fontFamily: 'var(--font-mono)' }}>{p.wpm}</td>
                                        <td style={{ fontWeight: 700, color: 'var(--rank-gold)' }}>{p.score}</td>
                                        <td>
                                            <button onClick={() => setSelectedAuditParticipant(p)} className="btn btn-sm"
                                                style={{ background: (p.antiCheatRiskScore || 0) > 40 ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', color: (p.antiCheatRiskScore || 0) > 40 ? '#ef4444' : '#10b981' }}>
                                                {p.antiCheatSeverity || 'Low'} ({p.antiCheatRiskScore || 0})
                                            </button>
                                        </td>
                                        <td>
                                            <button onClick={() => adjustScore(p.id, 10)} className="btn btn-sm"><FiPlus /></button>
                                            <button onClick={() => adjustScore(p.id, -10)} className="btn btn-sm"><FiMinus /></button>
                                            <button onClick={() => toggleFreezeParticipant(p.id)} className="btn btn-sm">
                                                {frozenIds.has(p.id) ? <FiLock /> : <FiUnlock />}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ══════ Winner Declaration Panel (shown after competition ends) ══════ */}
            {(settings?.status === 'ended' || winnerDeclareMode) && participants.length > 0 && (
                <div className="glass-card" style={{ marginTop: '24px', border: '2px solid rgba(251,191,36,0.3)', background: 'linear-gradient(180deg, rgba(251,191,36,0.04) 0%, transparent 100%)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            🏆 Winner Declaration Panel
                            <span style={{ padding: '4px 12px', borderRadius: 'var(--radius-full)', fontSize: '11px', fontWeight: 700, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.3)' }}>
                                Competition Ended
                            </span>
                        </h3>
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>📅 Payout Date:</label>
                            <input
                                type="date"
                                value={payoutDate}
                                onChange={e => setPayoutDate(e.target.value)}
                                className="glass-input"
                                style={{ padding: '8px 14px', fontSize: '13px', width: '170px' }}
                            />
                        </div>
                    </div>

                    {declareMsg && (
                        <div style={{
                            padding: '12px 18px', borderRadius: 'var(--radius-md)', marginBottom: '16px', fontSize: '14px', fontWeight: 700,
                            background: declareMsg.startsWith('✅') ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                            color: declareMsg.startsWith('✅') ? '#10b981' : '#ef4444',
                            border: `1px solid ${declareMsg.startsWith('✅') ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                        }}>
                            {declareMsg}
                        </div>
                    )}

                    {/* Final Standings Table */}
                    <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Rank</th>
                                    <th>Student</th>
                                    <th>WPM</th>
                                    <th>Accuracy</th>
                                    <th>Score</th>
                                    <th>Mistakes</th>
                                    <th>Prize (₹)</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...participants].sort((a, b) => (b.score || 0) - (a.score || 0)).map((p, i) => {
                                    const prizeAmount = i < 3 ? Math.round((form.prize || 0) * [0.5, 0.3, 0.2][i]) : 0;
                                    return (
                                        <tr key={p.id} style={{ background: i < 3 ? `rgba(251,191,36,${0.08 - i * 0.02})` : 'transparent' }}>
                                            <td style={{ fontWeight: 800, fontSize: '16px' }}>
                                                {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                                            </td>
                                            <td>
                                                <div style={{ fontWeight: 700 }}>{p.name}</div>
                                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{p.studentId || p.id}</div>
                                            </td>
                                            <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>{p.wpm || 0}</td>
                                            <td style={{ fontFamily: 'var(--font-mono)' }}>{p.accuracy || 0}%</td>
                                            <td style={{ fontWeight: 800, color: 'var(--rank-gold)' }}>{p.score || 0}</td>
                                            <td style={{ fontFamily: 'var(--font-mono)', color: '#ef4444' }}>{p.mistakes || 0}</td>
                                            <td style={{ fontWeight: 800, color: prizeAmount > 0 ? 'var(--accent-success)' : 'var(--text-muted)' }}>
                                                {prizeAmount > 0 ? `₹${prizeAmount}` : '—'}
                                            </td>
                                            <td>
                                                <span style={{
                                                    padding: '3px 10px', borderRadius: 'var(--radius-full)', fontSize: '11px', fontWeight: 700,
                                                    background: p.finished ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                                                    color: p.finished ? '#10b981' : '#f59e0b',
                                                }}>
                                                    {p.finished ? '✅ Done' : '⏳ Pending'}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Action Buttons */}
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
                        <button
                            onClick={declareWinners}
                            disabled={declareProcessing || declareMsg.startsWith('✅')}
                            className="btn btn-primary"
                            style={{
                                padding: '12px 32px', fontSize: '15px', fontWeight: 800,
                                background: declareMsg.startsWith('✅') ? 'var(--accent-success)' : 'var(--accent-gradient)',
                                opacity: declareProcessing ? 0.6 : 1,
                            }}
                        >
                            {declareProcessing ? '⏳ Publishing...' : declareMsg.startsWith('✅') ? '✅ Published!' : '🏆 Declare Winners & Publish to Hall of Fame'}
                        </button>
                        <button
                            onClick={() => { setWinnerDeclareMode(false); setDeclareMsg(''); resetPlayground(); }}
                            className="btn btn-secondary"
                            style={{ padding: '12px 24px' }}
                        >
                            <FiRefreshCw /> Reset & New Match
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
