import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { paragraphs } from '../../constants/theme';
import { FiSave, FiArrowLeft, FiClock, FiDollarSign, FiFileText, FiType, FiDelete, FiUsers, FiFilter } from 'react-icons/fi';

export default function CreateCompetition() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [form, setForm] = useState({
        title: '',
        duration: 60,
        prize: '',
        entryFee: '',
        paragraph: '',
        date: '',
        backspaceEnabled: true,
    });

    const instituteId = userData?.instituteId || '';

    // Batch & Student targeting
    const [batches, setBatches] = useState([]);
    const [students, setStudents] = useState([]);
    const [targetMode, setTargetMode] = useState('all'); // all | batch | students
    const [selectedBatches, setSelectedBatches] = useState([]);
    const [selectedStudents, setSelectedStudents] = useState([]);

    // Load batches & students
    useEffect(() => {
        if (!instituteId) return;
        const q1 = query(collection(db, 'batches'), where('instituteId', '==', instituteId));
        const unsub1 = onSnapshot(q1, snap => {
            setBatches(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        const q2 = query(collection(db, 'students'), where('instituteId', '==', instituteId));
        const unsub2 = onSnapshot(q2, snap => {
            setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        return () => { unsub1(); unsub2(); };
    }, [instituteId]);

    const update = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

    const toggleBatch = (batchId) => {
        setSelectedBatches(prev =>
            prev.includes(batchId) ? prev.filter(b => b !== batchId) : [...prev, batchId]
        );
    };

    const toggleStudent = (studentId) => {
        setSelectedStudents(prev =>
            prev.includes(studentId) ? prev.filter(s => s !== studentId) : [...prev, studentId]
        );
    };

    const filteredStudents = targetMode === 'batch' && selectedBatches.length > 0
        ? students.filter(s => selectedBatches.includes(s.batch))
        : students;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const compData = {
                title: form.title,
                duration: parseInt(form.duration),
                prize: form.prize ? parseInt(form.prize) : 0,
                entryFee: form.entryFee ? parseInt(form.entryFee) : 0,
                paragraph: form.paragraph || paragraphs[Math.floor(Math.random() * paragraphs.length)],
                date: form.date || new Date().toISOString().split('T')[0],
                backspaceEnabled: form.backspaceEnabled,
                status: 'upcoming',
                instituteId,
                createdAt: new Date().toISOString(),
                // Targeting info
                targetMode,
                targetBatches: targetMode === 'batch' ? selectedBatches : [],
                targetStudents: targetMode === 'students' ? selectedStudents : [],
            };
            const docRef = await addDoc(collection(db, 'competitions'), compData);
            console.log('Competition created with ID:', docRef.id);
            navigate('/admin');
        } catch (err) {
            console.error('Error creating competition:', err);
            if (err.code === 'permission-denied') {
                setError('❌ Firestore permission denied! Go to Firebase Console → Firestore → Rules and allow read/write.');
            } else {
                setError(`Error: ${err.message || err.code || 'Unknown error'}`);
            }
        }
        setLoading(false);
    };

    const loadRandomParagraph = () => {
        update('paragraph', paragraphs[Math.floor(Math.random() * paragraphs.length)]);
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '960px', margin: '0 auto' }}>
            <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{
                marginBottom: '24px', background: '#ffffff', border: '1.5px solid #cbd5e1',
                color: '#334155', borderRadius: '12px', padding: '10px 18px', fontWeight: 600
            }}>
                <FiArrowLeft /> Back to Dashboard
            </button>

            <div style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '24px',
                boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(15, 23, 42, 0.04)',
                overflow: 'hidden',
            }}>
                {/* Header */}
                <div style={{
                    padding: '24px 32px',
                    borderBottom: '1px solid #f1f5f9',
                    background: '#ffffff',
                    display: 'flex', alignItems: 'center', gap: '16px',
                }}>
                    <div style={{
                        width: '46px', height: '46px', borderRadius: '14px',
                        background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.1) 0%, rgba(79, 70, 229, 0.15) 100%)',
                        border: '1px solid rgba(79, 70, 229, 0.2)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: '#2563eb', flexShrink: 0,
                    }}>
                        <FiClock size={24} />
                    </div>
                    <div>
                        <h1 style={{
                            fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '22px',
                            color: '#0f172a', margin: 0, letterSpacing: '-0.02em',
                        }}>
                            Create Competition Challenge
                        </h1>
                        <p style={{ fontSize: '13.5px', color: '#64748b', margin: '3px 0 0 0', fontWeight: 500 }}>
                            Set up a new typing challenge — when you start it, all students will compete simultaneously
                        </p>
                    </div>
                </div>

                {error && (
                    <div style={{
                        margin: '20px 32px 0 32px',
                        padding: '14px 18px', borderRadius: '12px',
                        background: '#fef2f2', border: '1px solid #fecaca',
                        color: '#ef4444', fontSize: '13.5px', fontWeight: 600,
                    }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{
                    padding: '32px',
                    display: 'flex', flexDirection: 'column', gap: '22px',
                    background: '#ffffff',
                }}>
                    {/* Title */}
                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '7px' }}>
                            <FiType size={14} style={{ color: '#2563eb' }} />
                            Competition Title <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g., February Speed Challenge 2026"
                            value={form.title}
                            onChange={e => update('title', e.target.value)}
                            required
                            style={{
                                width: '100%', height: '46px', padding: '0 16px',
                                borderRadius: '12px', background: '#ffffff',
                                border: '1.5px solid #cbd5e1', fontSize: '15px', color: '#0f172a',
                                outline: 'none', transition: 'all 0.2s ease',
                            }}
                            onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3.5px rgba(37, 99, 235, 0.15)'; }}
                            onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                        />
                    </div>

                    {/* Duration & Date */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                        <div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '7px' }}>
                                <FiClock size={14} style={{ color: '#2563eb' }} />
                                Duration (minutes) <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <select
                                value={form.duration}
                                onChange={e => update('duration', e.target.value)}
                                style={{
                                    width: '100%', height: '46px', padding: '0 16px',
                                    borderRadius: '12px', background: '#ffffff',
                                    border: '1.5px solid #cbd5e1', fontSize: '15px', color: '#0f172a',
                                    outline: 'none', cursor: 'pointer',
                                }}
                            >
                                <option value={15}>15 seconds</option>
                                <option value={30}>30 seconds</option>
                                <option value={60}>1 minute</option>
                                <option value={120}>2 minutes</option>
                                <option value={300}>5 minutes</option>
                                <option value={600}>10 minutes</option>
                            </select>
                            
                            {/* Duration info */}
                            <div style={{
                                background: '#eff6ff', border: '1px solid #bfdbfe',
                                borderRadius: '10px', padding: '8px 12px', marginTop: '6px',
                                fontSize: '12px', color: '#1e40af',
                            }}>
                                💡 Total time participants have to complete the test.
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '7px' }}>
                                📅 Date
                            </label>
                            <input
                                type="date"
                                value={form.date}
                                onChange={e => update('date', e.target.value)}
                                style={{
                                    width: '100%', height: '46px', padding: '0 16px',
                                    borderRadius: '12px', background: '#ffffff',
                                    border: '1.5px solid #cbd5e1', fontSize: '15px', color: '#0f172a',
                                    outline: 'none',
                                }}
                            />
                        </div>
                    </div>

                    {/* Prize & Entry Fee */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                        <div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '7px' }}>
                                <FiDollarSign size={14} style={{ color: '#2563eb' }} />
                                Prize Pool (₹)
                            </label>
                            <input
                                type="number"
                                placeholder="0"
                                value={form.prize}
                                onChange={e => update('prize', e.target.value)}
                                style={{
                                    width: '100%', height: '46px', padding: '0 16px',
                                    borderRadius: '12px', background: '#ffffff',
                                    border: '1.5px solid #cbd5e1', fontSize: '15px', color: '#0f172a',
                                }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '7px' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <FiCreditCard size={14} style={{ color: '#2563eb' }} />
                                    Entry Fee (₹)
                                </span>
                                {(Number(form.entryFee) === 0 || !form.entryFee) && (
                                    <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '9999px', background: '#ecfdf5', color: '#059669' }}>
                                        ✨ FREE
                                    </span>
                                )}
                            </label>
                            <input
                                type="number"
                                placeholder="0 = Free"
                                value={form.entryFee}
                                onChange={e => update('entryFee', e.target.value)}
                                style={{
                                    width: '100%', height: '46px', padding: '0 16px',
                                    borderRadius: '12px', background: '#ffffff',
                                    border: '1.5px solid #cbd5e1', fontSize: '15px', color: '#0f172a',
                                }}
                            />
                        </div>
                    </div>

                    {/* Backspace Toggle */}
                    <div style={{
                        padding: '16px', background: '#f8fafc',
                        border: '1px solid #e2e8f0', borderRadius: '14px',
                    }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>
                            <FiDelete size={14} style={{ color: '#2563eb' }} /> Backspace Behavior
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                            <button type="button" className={`toggle-switch ${form.backspaceEnabled ? 'active' : ''}`}
                                onClick={() => update('backspaceEnabled', !form.backspaceEnabled)}>
                                <div className="toggle-knob" />
                            </button>
                            <span style={{ fontSize: '13.5px', color: form.backspaceEnabled ? '#059669' : '#dc2626', fontWeight: 600 }}>
                                {form.backspaceEnabled
                                    ? '✓ Students CAN use backspace to correct mistakes'
                                    : '✕ Students CANNOT use backspace — mistakes cannot be undone'}
                            </span>
                        </div>
                    </div>

                    {/* Target Selection */}
                    <div style={{
                        padding: '16px', background: '#f8fafc',
                        border: '1px solid #e2e8f0', borderRadius: '14px',
                    }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b', marginBottom: '10px' }}>
                            <FiFilter size={14} style={{ color: '#2563eb' }} /> Target Participants
                        </label>
                        <div style={{ display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
                            {[
                                { id: 'all', label: '🌐 All Students', desc: 'Open to everyone' },
                                { id: 'batch', label: '📦 By Batch', desc: 'Select specific batches' },
                                { id: 'students', label: '👤 Specific Students', desc: 'Hand-pick students' },
                            ].map(m => (
                                <button key={m.id} type="button" onClick={() => setTargetMode(m.id)}
                                    style={{
                                        flex: 1, minWidth: '160px', padding: '12px', borderRadius: '12px', cursor: 'pointer',
                                        border: targetMode === m.id ? '2px solid #2563eb' : '1px solid #cbd5e1',
                                        background: targetMode === m.id ? '#eff6ff' : '#ffffff',
                                        textAlign: 'center', transition: 'all 0.15s ease',
                                    }}>
                                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: targetMode === m.id ? '#2563eb' : '#1e293b' }}>{m.label}</div>
                                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{m.desc}</div>
                                </button>
                            ))}
                        </div>

                        {/* Batch selector */}
                        {targetMode === 'batch' && (
                            <div style={{ marginTop: '12px' }}>
                                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569', marginBottom: '8px' }}>
                                    Select batches ({selectedBatches.length} selected):
                                </div>
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                    {batches.length === 0 ? (
                                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>No batches found. Create batches from Student Manager first.</span>
                                    ) : batches.map(b => (
                                        <button key={b.id} type="button" onClick={() => toggleBatch(b.id)}
                                            style={{
                                                padding: '8px 16px', borderRadius: '9999px', cursor: 'pointer',
                                                fontSize: '12.5px', fontWeight: 600, transition: 'all 0.15s ease',
                                                background: selectedBatches.includes(b.id) ? '#2563eb' : '#ffffff',
                                                color: selectedBatches.includes(b.id) ? '#ffffff' : '#334155',
                                                border: selectedBatches.includes(b.id) ? '1px solid #2563eb' : '1px solid #cbd5e1',
                                            }}>
                                            {selectedBatches.includes(b.id) ? '✓ ' : ''}{b.name || b.id}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Student selector */}
                        {targetMode === 'students' && (
                            <div style={{ marginTop: '12px' }}>
                                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569', marginBottom: '8px' }}>
                                    Select students ({selectedStudents.length} selected):
                                </div>
                                <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: '12px', background: '#ffffff', padding: '8px' }}>
                                    {students.length === 0 ? (
                                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>No students found.</span>
                                    ) : students.map(s => (
                                        <label key={s.id}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px',
                                                borderRadius: '8px', cursor: 'pointer', transition: 'background 0.15s',
                                                background: selectedStudents.includes(s.id) ? '#eff6ff' : 'transparent',
                                            }}>
                                            <input type="checkbox" checked={selectedStudents.includes(s.id)}
                                                onChange={() => toggleStudent(s.id)}
                                                style={{ accentColor: '#2563eb', width: '16px', height: '16px' }} />
                                            <div>
                                                <div style={{ fontWeight: 600, fontSize: '13px', color: '#0f172a' }}>{s.name}</div>
                                                <div style={{ fontSize: '11px', color: '#64748b' }}>{s.studentId} • {s.batch || 'No batch'}</div>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Typing Paragraph */}
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#1e293b' }}>
                                <FiFileText size={14} style={{ color: '#2563eb' }} />
                                Typing Paragraph
                            </label>
                            <button type="button" onClick={loadRandomParagraph} className="btn btn-sm btn-secondary" style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '4px 12px', fontSize: '12px', fontWeight: 600 }}>
                                🎲 Random Paragraph
                            </button>
                        </div>
                        <textarea
                            placeholder="Enter the paragraph students will type, or click Random..."
                            value={form.paragraph}
                            onChange={e => update('paragraph', e.target.value)}
                            rows={4}
                            style={{
                                width: '100%', minHeight: '140px', padding: '14px 16px',
                                borderRadius: '12px', background: '#ffffff',
                                border: '1.5px solid #cbd5e1', fontSize: '14.5px', color: '#0f172a',
                                outline: 'none', lineHeight: 1.6,
                            }}
                            onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3.5px rgba(37, 99, 235, 0.15)'; }}
                            onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                        />
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px', paddingTop: '18px', borderTop: '1px solid #f1f5f9' }}>
                        <button type="button" onClick={() => navigate('/admin')} className="btn btn-secondary" style={{
                            height: '46px', padding: '0 24px', borderRadius: '12px', background: '#ffffff',
                            border: '1.5px solid #cbd5e1', color: '#334155', fontWeight: 600
                        }}>
                            Cancel
                        </button>
                        <button type="submit" disabled={loading} style={{
                            height: '46px', padding: '0 28px', borderRadius: '12px',
                            background: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
                            color: '#ffffff', fontSize: '15px', fontWeight: 700,
                            border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: '8px',
                            boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
                        }}>
                            {loading ? 'Creating...' : <><FiSave /> Create Competition</>}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
