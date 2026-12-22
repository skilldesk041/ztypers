import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, deleteDoc, doc, onSnapshot, updateDoc, getDocs, query, where, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
    FiArrowLeft, FiPlus, FiTrash2, FiUsers, FiEdit2, FiCheck, FiX,
    FiPlay, FiSearch, FiClock, FiBook, FiUser, FiCheckSquare, FiSquare, FiSave
} from 'react-icons/fi';

export default function BatchManager() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const [batches, setBatches] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);

    // Create / Edit Batch Modal
    const [showBatchModal, setShowBatchModal] = useState(false);
    const [editingBatch, setEditingBatch] = useState(null);
    const [batchForm, setBatchForm] = useState({
        name: '',
        course: 'English Typing',
        timing: '10:00 AM - 11:00 AM',
        teacher: '',
        status: 'active',
    });

    // Assign Students Modal
    const [assignModal, setAssignModal] = useState(null);
    const [selectedStudents, setSelectedStudents] = useState([]);
    const [assignSearch, setAssignSearch] = useState('');

    const [saving, setSaving] = useState(false);
    const [actionMsg, setActionMsg] = useState('');

    const instituteId = userData?.instituteId || userData?.uid || 'default';

    // 1. Subscribe to Batches and Students
    useEffect(() => {
        let q1 = query(collection(db, 'batches'), where('instituteId', '==', instituteId));
        const unsub1 = onSnapshot(q1, (snap) => {
            let list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            if (list.length === 0 && instituteId !== 'default') {
                getDocs(collection(db, 'batches')).then(allSnap => {
                    setBatches(allSnap.docs.map(d => ({ id: d.id, ...d.data() })));
                    setLoading(false);
                }).catch(() => setLoading(false));
            } else {
                setBatches(list.sort((a, b) => (a.name || '').localeCompare(b.name || '')));
                setLoading(false);
            }
        }, () => {
            getDocs(collection(db, 'batches')).then(snap => {
                setBatches(snap.docs.map(d => ({ id: d.id, ...d.data() })));
                setLoading(false);
            }).catch(() => setLoading(false));
        });

        let q2 = query(collection(db, 'students'), where('instituteId', '==', instituteId));
        const unsub2 = onSnapshot(q2, (snap) => {
            let list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            if (list.length === 0 && instituteId !== 'default') {
                getDocs(collection(db, 'students')).then(allSnap => {
                    setStudents(allSnap.docs.map(d => ({ id: d.id, ...d.data() })));
                }).catch(() => {});
            } else {
                setStudents(list.sort((a, b) => (a.name || '').localeCompare(b.name || '')));
            }
        }, () => {
            getDocs(collection(db, 'students')).then(snap => {
                setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            }).catch(() => {});
        });

        return () => { unsub1(); unsub2(); };
    }, [instituteId]);

    // Open Create Batch Modal
    const openCreateModal = () => {
        setEditingBatch(null);
        setBatchForm({
            name: '',
            course: 'English Typing',
            timing: '10:00 AM - 11:00 AM',
            teacher: '',
            status: 'active',
        });
        setShowBatchModal(true);
    };

    // Open Edit Batch Modal
    const openEditModal = (batch) => {
        setEditingBatch(batch);
        setBatchForm({
            name: batch.name || '',
            course: batch.course || 'English Typing',
            timing: batch.timing || '',
            teacher: batch.teacher || '',
            status: batch.status || 'active',
        });
        setShowBatchModal(true);
    };

    // Save Batch (Create or Update)
    const handleSaveBatch = async (e) => {
        e.preventDefault();
        if (!batchForm.name.trim()) return;

        setSaving(true);
        try {
            const data = {
                name: batchForm.name.trim(),
                course: batchForm.course.trim(),
                timing: batchForm.timing.trim(),
                teacher: batchForm.teacher.trim(),
                status: batchForm.status || 'active',
                instituteId,
                updatedAt: new Date().toISOString(),
            };

            if (editingBatch) {
                await updateDoc(doc(db, 'batches', editingBatch.id), data);
                setBatches(prev => prev.map(b => b.id === editingBatch.id ? { ...b, ...data } : b));
                setActionMsg(`✓ Batch "${data.name}" updated successfully!`);
            } else {
                const docRef = await addDoc(collection(db, 'batches'), {
                    ...data,
                    studentIds: [],
                    createdAt: new Date().toISOString(),
                });
                setBatches(prev => [...prev, { id: docRef.id, ...data, studentIds: [] }]);
                setActionMsg(`✓ Batch "${data.name}" created successfully!`);
            }

            setShowBatchModal(false);
            setTimeout(() => setActionMsg(''), 3000);
        } catch (err) {
            console.error('Error saving batch:', err);
            alert('Error saving batch: ' + err.message);
        }
        setSaving(false);
    };

    // Delete Batch
    const deleteBatch = async (id) => {
        const batch = batches.find(b => b.id === id);
        if (!window.confirm(`Are you sure you want to delete batch "${batch?.name || id}"?`)) return;

        try {
            if (batch?.studentIds) {
                for (const sid of batch.studentIds) {
                    await updateDoc(doc(db, 'students', sid), { batch: 'General', batchId: '' }).catch(() => {});
                }
            }
            await deleteDoc(doc(db, 'batches', id));
            setBatches(prev => prev.filter(b => b.id !== id));
            setActionMsg('✓ Batch deleted successfully.');
            setTimeout(() => setActionMsg(''), 3000);
        } catch (err) {
            console.error('Error deleting batch:', err);
            alert('Error deleting batch: ' + err.message);
        }
    };

    // Open Assign Students Modal
    const openAssign = (batch) => {
        setAssignModal(batch);
        setSelectedStudents(batch.studentIds || []);
        setAssignSearch('');
    };

    const toggleStudent = (sid) => {
        setSelectedStudents(prev =>
            prev.includes(sid) ? prev.filter(s => s !== sid) : [...prev, sid]
        );
    };

    const selectAllFiltered = (filteredList) => {
        const filteredIds = filteredList.map(s => s.id);
        const allSelected = filteredIds.every(id => selectedStudents.includes(id));
        if (allSelected) {
            setSelectedStudents(prev => prev.filter(id => !filteredIds.includes(id)));
        } else {
            setSelectedStudents(prev => Array.from(new Set([...prev, ...filteredIds])));
        }
    };

    // Save Student Assignments
    const saveAssignment = async () => {
        if (!assignModal) return;
        setSaving(true);
        try {
            await updateDoc(doc(db, 'batches', assignModal.id), {
                studentIds: selectedStudents,
                updatedAt: new Date().toISOString(),
            });

            // Update student records
            for (const s of students) {
                if (selectedStudents.includes(s.id)) {
                    await updateDoc(doc(db, 'students', s.id), {
                        batch: assignModal.name,
                        batchId: assignModal.id,
                    }).catch(() => {});
                } else if (s.batchId === assignModal.id || s.batch === assignModal.name) {
                    await updateDoc(doc(db, 'students', s.id), {
                        batch: 'General',
                        batchId: '',
                    }).catch(() => {});
                }
            }

            setBatches(prev => prev.map(b => b.id === assignModal.id ? { ...b, studentIds: selectedStudents } : b));
            setAssignModal(null);
            setActionMsg(`✓ Assigned ${selectedStudents.length} students to "${assignModal.name}"!`);
            setTimeout(() => setActionMsg(''), 4000);
        } catch (err) {
            console.error('Error saving assignments:', err);
            alert('Error saving assignments: ' + err.message);
        }
        setSaving(false);
    };

    // Filter Students inside Assign Modal
    const filteredAssignStudents = useMemo(() => {
        const qText = assignSearch.toLowerCase().trim();
        if (!qText) return students;
        return students.filter(s =>
            (s.name || '').toLowerCase().includes(qText) ||
            (s.studentId || s.id || '').toLowerCase().includes(qText) ||
            (s.phone || '').toLowerCase().includes(qText)
        );
    }, [students, assignSearch]);

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1200px' }}>
            {/* Header */}
            <div className="page-header" style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                        <button onClick={() => navigate('/admin')} className="btn btn-secondary btn-sm" style={{ marginBottom: '8px' }}>
                            <FiArrowLeft /> Back to Admin
                        </button>
                        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <FiUsers /> Batch Management
                        </h1>
                        <p className="page-subtitle">Organize classes, course timings, instructor assignments, and assign students with instant search</p>
                    </div>

                    <button onClick={openCreateModal} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FiPlus /> Create New Batch
                    </button>
                </div>
            </div>

            {/* Notification Banner */}
            {actionMsg && (
                <div style={{
                    padding: '12px 18px', background: 'rgba(16,185,129,0.15)', border: '1px solid var(--accent-success)',
                    color: 'var(--accent-success)', borderRadius: 'var(--radius-md)', marginBottom: '18px',
                    fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                    <FiCheck /> {actionMsg}
                </div>
            )}

            {/* Batches Grid */}
            {loading ? (
                <div className="glass-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Loading batches...
                </div>
            ) : batches.length === 0 ? (
                <div className="glass-card" style={{ textAlign: 'center', padding: '56px 20px' }}>
                    <div style={{ fontSize: '48px', marginBottom: '16px' }}>📚</div>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '20px', marginBottom: '8px' }}>
                        No Batches Created Yet
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '440px', margin: '0 auto 24px' }}>
                        Create your first typing batch to schedule classes, track attendance, and run batch competitions.
                    </p>
                    <button onClick={openCreateModal} className="btn btn-primary">
                        <FiPlus /> Create First Batch
                    </button>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
                    {batches.map(b => {
                        const count = (b.studentIds || []).length;
                        return (
                            <div key={b.id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px', margin: 0 }}>
                                            {b.name}
                                        </h3>
                                        <span style={{
                                            padding: '3px 10px', borderRadius: 'var(--radius-full)', fontSize: '11px', fontWeight: 800,
                                            background: b.status === 'active' || !b.status ? 'rgba(16,185,129,0.15)' : 'rgba(100,116,139,0.15)',
                                            color: b.status === 'active' || !b.status ? 'var(--accent-success)' : 'var(--text-muted)',
                                        }}>
                                            {b.status === 'active' || !b.status ? 'Active' : 'Archived'}
                                        </span>
                                    </div>

                                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '18px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <FiBook style={{ color: 'var(--accent-primary)' }} /> Course: <strong>{b.course || 'Typing Mastery'}</strong>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <FiClock style={{ color: 'var(--accent-warning)' }} /> Timing: <strong>{b.timing || 'Flexible'}</strong>
                                        </div>
                                        {b.teacher && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <FiUser style={{ color: '#0ea5e9' }} /> Teacher: <strong>{b.teacher}</strong>
                                            </div>
                                        )}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                                            <FiUsers style={{ color: 'var(--accent-success)' }} /> Enrolled Students: <strong style={{ color: 'var(--text-primary)', fontSize: '14px' }}>{count}</strong>
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--bg-glass-border)', paddingTop: '16px' }}>
                                    <button onClick={() => openAssign(b)} className="btn btn-primary btn-sm" style={{ flex: 2, justifyContent: 'center' }}>
                                        <FiUsers /> Assign Students ({count})
                                    </button>
                                    <button onClick={() => openEditModal(b)} className="btn btn-secondary btn-sm" title="Edit Batch">
                                        <FiEdit2 size={13} />
                                    </button>
                                    <button onClick={() => deleteBatch(b.id)} className="btn btn-danger btn-sm" title="Delete Batch">
                                        <FiTrash2 size={13} />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ════════════════════ CREATE / EDIT BATCH MODAL ════════════════════ */}
            {showBatchModal && (
                <div className="modal-overlay" onClick={() => setShowBatchModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{
                        maxWidth: '500px', width: '100%',
                        background: 'var(--bg-glass)', backdropFilter: 'blur(24px)',
                        border: '1px solid var(--bg-glass-border)', borderRadius: '20px',
                        padding: '28px', boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '20px', margin: 0 }}>
                                {editingBatch ? '✏️ Edit Batch' : '📚 Create New Batch'}
                            </h2>
                            <button onClick={() => setShowBatchModal(false)} className="btn-icon"><FiX size={18} /></button>
                        </div>

                        <form onSubmit={handleSaveBatch}>
                            <div className="form-group">
                                <label className="input-label">Batch Name *</label>
                                <input
                                    type="text"
                                    className="input"
                                    placeholder="e.g. Morning Speedsters (10 AM)"
                                    value={batchForm.name}
                                    onChange={e => setBatchForm(prev => ({ ...prev, name: e.target.value }))}
                                    required
                                />
                            </div>

                            <div className="form-row">
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Course Type</label>
                                    <input
                                        type="text"
                                        className="input"
                                        placeholder="e.g. English Typing"
                                        value={batchForm.course}
                                        onChange={e => setBatchForm(prev => ({ ...prev, course: e.target.value }))}
                                    />
                                </div>

                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Timing / Schedule</label>
                                    <input
                                        type="text"
                                        className="input"
                                        placeholder="e.g. 10:00 AM - 11:00 AM"
                                        value={batchForm.timing}
                                        onChange={e => setBatchForm(prev => ({ ...prev, timing: e.target.value }))}
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Instructor / Teacher Name</label>
                                    <input
                                        type="text"
                                        className="input"
                                        placeholder="e.g. Sir Vinkal"
                                        value={batchForm.teacher}
                                        onChange={e => setBatchForm(prev => ({ ...prev, teacher: e.target.value }))}
                                    />
                                </div>

                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Status</label>
                                    <select
                                        className="input"
                                        value={batchForm.status}
                                        onChange={e => setBatchForm(prev => ({ ...prev, status: e.target.value }))}
                                    >
                                        <option value="active">Active</option>
                                        <option value="archived">Archived</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '20px' }}>
                                <button type="button" onClick={() => setShowBatchModal(false)} className="btn btn-secondary">
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving} className="btn btn-primary" style={{ minWidth: '130px' }}>
                                    {saving ? 'Saving...' : <><FiSave /> {editingBatch ? 'Save Changes' : 'Create Batch'}</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ════════════════════ ASSIGN STUDENTS WITH REAL-TIME SEARCH MODAL ════════════════════ */}
            {assignModal && (
                <div className="modal-overlay" onClick={() => setAssignModal(null)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{
                        maxWidth: '640px', width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column',
                        background: 'var(--bg-glass)', backdropFilter: 'blur(24px)',
                        border: '1px solid var(--bg-glass-border)', borderRadius: '20px',
                        padding: '24px', boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                            <div>
                                <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '20px', margin: 0 }}>
                                    👥 Assign Students: {assignModal.name}
                                </h2>
                                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                                    Select students to enroll in this batch. Currently selected: <strong style={{ color: 'var(--accent-primary)' }}>{selectedStudents.length}</strong>
                                </p>
                            </div>
                            <button onClick={() => setAssignModal(null)} className="btn-icon"><FiX size={18} /></button>
                        </div>

                        {/* Search Bar inside Assign Modal */}
                        <div style={{ marginBottom: '14px', display: 'flex', gap: '10px', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, background: 'var(--bg-input)', padding: '8px 14px', borderRadius: 'var(--radius-md)' }}>
                                <FiSearch style={{ color: 'var(--text-muted)' }} />
                                <input
                                    type="text"
                                    className="input"
                                    placeholder="Search by Name, Student ID, Phone Number..."
                                    value={assignSearch}
                                    onChange={e => setAssignSearch(e.target.value)}
                                    style={{ border: 'none', background: 'transparent', padding: 0 }}
                                />
                                {assignSearch && (
                                    <button onClick={() => setAssignSearch('')} className="btn-icon" style={{ padding: '2px' }}><FiX size={14} /></button>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => selectAllFiltered(filteredAssignStudents)}
                                className="btn btn-secondary btn-sm"
                                style={{ whiteSpace: 'nowrap' }}
                            >
                                {filteredAssignStudents.every(s => selectedStudents.includes(s.id)) ? 'Clear Matching' : 'Select Matching'}
                            </button>
                        </div>

                        {/* Students Selection List */}
                        <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--bg-glass-border)', borderRadius: 'var(--radius-md)', padding: '8px' }}>
                            {filteredAssignStudents.length === 0 ? (
                                <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                                    No students matching "{assignSearch}".
                                </div>
                            ) : (
                                filteredAssignStudents.map(s => {
                                    const isSelected = selectedStudents.includes(s.id);
                                    const inAnotherBatch = s.batch && s.batch !== 'General' && s.batch !== assignModal.name;

                                    return (
                                        <div
                                            key={s.id}
                                            onClick={() => toggleStudent(s.id)}
                                            style={{
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                                padding: '10px 14px', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                                                background: isSelected ? 'rgba(124,58,237,0.15)' : 'transparent',
                                                borderBottom: '1px solid var(--bg-glass-border)',
                                                transition: 'background 0.15s ease',
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <div style={{ color: isSelected ? 'var(--accent-primary)' : 'var(--text-muted)', fontSize: '18px' }}>
                                                    {isSelected ? <FiCheckSquare /> : <FiSquare />}
                                                </div>
                                                <div>
                                                    <div style={{ fontWeight: 700, fontSize: '14px' }}>{s.name}</div>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', gap: '8px' }}>
                                                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)', fontWeight: 700 }}>{s.studentId || s.id}</span>
                                                        {s.phone && <span>• 📞 {s.phone}</span>}
                                                    </div>
                                                </div>
                                            </div>

                                            <div>
                                                {isSelected ? (
                                                    <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-success)', background: 'rgba(16,185,129,0.15)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                                                        ✓ Enrolled
                                                    </span>
                                                ) : inAnotherBatch ? (
                                                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px' }}>
                                                        In: {s.batch}
                                                    </span>
                                                ) : null}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* Modal Action Buttons */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '18px' }}>
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                {selectedStudents.length} of {students.length} students selected
                            </span>
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <button type="button" onClick={() => setAssignModal(null)} className="btn btn-secondary">
                                    Cancel
                                </button>
                                <button type="button" onClick={saveAssignment} disabled={saving} className="btn btn-primary" style={{ minWidth: '140px' }}>
                                    {saving ? 'Saving...' : <><FiCheck /> Save Assignment</>}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
