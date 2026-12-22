import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, setDoc, collection, onSnapshot, query, where, addDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
    PLATFORM_FEE_TYPES, DISTRIBUTION_MODES, REMAINDER_STRATEGIES, PRIZE_PRESETS,
    calculateFinancialPool, calculatePrizeDistribution, validatePrizeConfiguration,
    createFinancialSnapshot, formatINR, paiseToRupees, rupeesToPaise
} from '../../lib/prizeEngine';
import { createAuditRecord, AUDIT_CATEGORIES, AUDIT_ACTIONS, AUDIT_SEVERITY } from '../../lib/auditLogger';
import { paragraphs } from '../../constants/theme';
import {
    FiArrowLeft, FiUsers, FiDollarSign, FiAward, FiLock, FiUnlock,
    FiRefreshCw, FiCheck, FiAlertTriangle, FiPlus, FiTrash2, FiSave,
    FiShield, FiSearch, FiFilter, FiX, FiCheckSquare, FiSquare
} from 'react-icons/fi';

export default function PrizeCalculator() {
    const navigate = useNavigate();
    const { compId } = useParams();
    const { userData } = useAuth();

    const [competitions, setCompetitions] = useState([]);
    const [selectedCompId, setSelectedCompId] = useState(compId || '');
    const [selectedComp, setSelectedComp] = useState(null);

    // Student selection state
    const [allStudents, setAllStudents] = useState([]);
    const [allBatches, setAllBatches] = useState([]);
    const [studentSearch, setStudentSearch] = useState('');
    const [filterBatch, setFilterBatch] = useState('all');
    const [filterStatus, setFilterStatus] = useState('all');
    const [selectedStudentIds, setSelectedStudentIds] = useState([]);

    // Create Competition Modal state
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newCompForm, setNewCompForm] = useState({
        title: '',
        description: '',
        date: new Date().toISOString().split('T')[0],
        startTime: '10:00',
        duration: 60,
        difficulty: 'medium',
        entryFee: 100,
        isPrizeCompetition: true,
    });
    const [creatingComp, setCreatingComp] = useState(false);

    // Finance inputs
    const [entryFee, setEntryFee] = useState('100');
    const [platformFeeType, setPlatformFeeType] = useState(PLATFORM_FEE_TYPES.PERCENTAGE);
    const [platformFeeValue, setPlatformFeeValue] = useState('20');
    const [otherDeductions, setOtherDeductions] = useState('0');

    // Distribution inputs
    const [distributionMode, setDistributionMode] = useState(DISTRIBUTION_MODES.TOP_3);
    const [customRules, setCustomRules] = useState(PRIZE_PRESETS.TOP_3_STANDARD);
    const [winnerCount, setWinnerCount] = useState(3);
    const [remainderStrategy, setRemainderStrategy] = useState(REMAINDER_STRATEGIES.ADD_TO_FIRST);

    // State & Lock status
    const [isLocked, setIsLocked] = useState(false);
    const [lockedSnapshot, setLockedSnapshot] = useState(null);
    const [saving, setSaving] = useState(false);
    const [saveMsg, setSaveMsg] = useState({ type: '', text: '' });

    const instituteId = userData?.instituteId || 'default';

    // 1. Subscribe to Competitions
    useEffect(() => {
        const q = instituteId
            ? query(collection(db, 'competitions'), where('instituteId', '==', instituteId))
            : collection(db, 'competitions');

        const unsub = onSnapshot(q, snap => {
            const comps = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            comps.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setCompetitions(comps);
        });
        return () => unsub();
    }, [instituteId]);

    // 2. Subscribe to Students & Batches
    useEffect(() => {
        if (!instituteId) return;
        const q1 = query(collection(db, 'students'), where('instituteId', '==', instituteId));
        const unsub1 = onSnapshot(q1, snap => {
            setAllStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        const q2 = query(collection(db, 'batches'), where('instituteId', '==', instituteId));
        const unsub2 = onSnapshot(q2, snap => {
            setAllBatches(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        return () => { unsub1(); unsub2(); };
    }, [instituteId]);

    // 3. Load Competition Data when selected
    useEffect(() => {
        if (!selectedCompId) {
            setSelectedComp(null);
            setIsLocked(false);
            setLockedSnapshot(null);
            setSelectedStudentIds([]);
            return;
        }

        const comp = competitions.find(c => c.id === selectedCompId);
        if (comp) {
            setSelectedComp(comp);
            if (comp.selectedStudentIds && Array.isArray(comp.selectedStudentIds)) {
                setSelectedStudentIds(comp.selectedStudentIds);
            }
            if (comp.entryFee !== undefined) {
                setEntryFee(String(comp.entryFee));
            }
            if (comp.financialSnapshot) {
                const s = comp.financialSnapshot;
                setLockedSnapshot(s);
                setIsLocked(s.status === 'locked');
                setEntryFee(String(paiseToRupees(s.entryFeePaise) || comp.entryFee || '100'));
                setPlatformFeeType(s.platformFeeType || PLATFORM_FEE_TYPES.PERCENTAGE);
                setPlatformFeeValue(String(s.platformFeeValue || '20'));
                setOtherDeductions(String(paiseToRupees(s.otherDeductionsPaise) || '0'));
                setDistributionMode(s.distributionMode || DISTRIBUTION_MODES.TOP_3);
                setRemainderStrategy(s.remainderStrategy || REMAINDER_STRATEGIES.ADD_TO_FIRST);
                if (s.distributionRules) {
                    setCustomRules(s.distributionRules);
                }
            } else {
                setIsLocked(false);
                setLockedSnapshot(null);
            }
        }
    }, [selectedCompId, competitions]);

    // Filter students for custom selection
    const filteredStudents = useMemo(() => {
        return allStudents.filter(s => {
            const matchesSearch = (s.name || '').toLowerCase().includes(studentSearch.toLowerCase()) ||
                (s.email || '').toLowerCase().includes(studentSearch.toLowerCase());
            const matchesBatch = filterBatch === 'all' || s.batch === filterBatch || s.batchId === filterBatch;
            const matchesStatus = filterStatus === 'all' || (filterStatus === 'active' ? s.status !== 'inactive' : s.status === 'inactive');
            return matchesSearch && matchesBatch && matchesStatus;
        });
    }, [allStudents, studentSearch, filterBatch, filterStatus]);

    // Student selection handlers
    const handleToggleStudent = (id) => {
        if (isLocked) return;
        setSelectedStudentIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleSelectAllFiltered = () => {
        if (isLocked) return;
        const filteredIds = filteredStudents.map(s => s.id);
        setSelectedStudentIds(prev => Array.from(new Set([...prev, ...filteredIds])));
    };

    const handleClearAllSelected = () => {
        if (isLocked) return;
        setSelectedStudentIds([]);
    };

    const handleRemoveSelectedStudent = (id) => {
        if (isLocked) return;
        setSelectedStudentIds(prev => prev.filter(x => x !== id));
    };

    // Confirmed participant count
    const participantCount = isLocked && lockedSnapshot ? lockedSnapshot.participantCount : selectedStudentIds.length;

    // Realtime Financial Pool Calculation
    const financialPool = useMemo(() => {
        return calculateFinancialPool({
            participantCount,
            entryFee,
            platformFeeType,
            platformFeeValue,
            otherDeductions,
        });
    }, [participantCount, entryFee, platformFeeType, platformFeeValue, otherDeductions]);

    // Realtime Prize Distribution Calculation
    const distributionResult = useMemo(() => {
        return calculatePrizeDistribution({
            prizePoolPaise: financialPool.prizePoolPaise,
            distributionMode,
            customRules,
            winnerCount,
            remainderStrategy,
        });
    }, [financialPool.prizePoolPaise, distributionMode, customRules, winnerCount, remainderStrategy]);

    // Configuration Validation
    const validation = useMemo(() => {
        return validatePrizeConfiguration({ financialPool, distributionResult });
    }, [financialPool, distributionResult]);

    // Distribution Mode Change
    const handleModeChange = (mode) => {
        setDistributionMode(mode);
        if (mode === DISTRIBUTION_MODES.TOP_3) {
            setCustomRules(PRIZE_PRESETS.TOP_3_STANDARD);
        } else if (mode === DISTRIBUTION_MODES.TOP_5) {
            setCustomRules(PRIZE_PRESETS.TOP_5_STANDARD);
        } else if (mode === DISTRIBUTION_MODES.SINGLE_WINNER) {
            setCustomRules([{ rank: 1, percentage: 100 }]);
        }
    };

    const handleAddRank = () => {
        const nextRank = customRules.length + 1;
        setCustomRules([...customRules, { rank: nextRank, percentage: 0 }]);
    };

    const handleRemoveRank = (idx) => {
        const updated = customRules.filter((_, i) => i !== idx).map((r, i) => ({ ...r, rank: i + 1 }));
        setCustomRules(updated);
    };

    const handlePercentageChange = (idx, val) => {
        const updated = [...customRules];
        updated[idx].percentage = Number(val) || 0;
        setCustomRules(updated);
    };

    // Quick Create Prize Competition
    const handleCreateCompetition = async (e) => {
        e.preventDefault();
        if (!newCompForm.title.trim()) return;
        setCreatingComp(true);
        try {
            const compData = {
                title: newCompForm.title,
                description: newCompForm.description || '',
                date: newCompForm.date,
                startTime: newCompForm.startTime,
                duration: parseInt(newCompForm.duration) || 60,
                difficulty: newCompForm.difficulty || 'medium',
                entryFee: parseInt(newCompForm.entryFee) || 0,
                isPrizeCompetition: newCompForm.isPrizeCompetition,
                paragraph: paragraphs[Math.floor(Math.random() * paragraphs.length)],
                status: 'upcoming',
                instituteId,
                selectedStudentIds: [],
                createdAt: new Date().toISOString(),
            };

            const docRef = await addDoc(collection(db, 'competitions'), compData);
            setSelectedCompId(docRef.id);
            setEntryFee(String(newCompForm.entryFee || 100));
            setShowCreateModal(false);
            setSaveMsg({ type: 'success', text: `Tournament "${newCompForm.title}" created successfully!` });
        } catch (err) {
            setSaveMsg({ type: 'error', text: 'Error creating competition: ' + err.message });
        }
        setCreatingComp(false);
    };

    // Save Draft
    const handleSaveDraft = async () => {
        if (!selectedCompId) {
            setSaveMsg({ type: 'error', text: 'Please select or create a competition to link.' });
            return;
        }
        setSaving(true);
        try {
            const snapshot = createFinancialSnapshot({
                competitionId: selectedCompId,
                instituteId,
                financialPool,
                distributionResult,
                distributionMode,
                remainderStrategy,
                lockedBy: userData?.name || 'admin',
                status: 'draft',
            });

            await setDoc(doc(db, 'competitions', selectedCompId), {
                financialSnapshot: snapshot,
                financialSnapshotId: snapshot.id,
                selectedStudentIds,
                entryFee: parseInt(entryFee) || 0,
                prize: financialPool.prizePoolRupees,
                isPrizeCompetition: true,
                updatedAt: new Date().toISOString(),
            }, { merge: true });

            setSaveMsg({ type: 'success', text: 'Draft configuration and participant list saved.' });
        } catch (err) {
            setSaveMsg({ type: 'error', text: 'Error: ' + err.message });
        }
        setSaving(false);
    };

    // Lock Prize Snapshot (Authoritative & Immutable)
    const handleLockPrize = async () => {
        if (!selectedCompId) {
            setSaveMsg({ type: 'error', text: 'Please select a competition to lock.' });
            return;
        }
        if (selectedStudentIds.length === 0) {
            setSaveMsg({ type: 'error', text: 'Please select at least 1 participant before locking.' });
            return;
        }
        if (!validation.valid) {
            setSaveMsg({ type: 'error', text: validation.error });
            return;
        }

        const confirmMsg = `Are you sure you want to LOCK this prize configuration?\n\n` +
            `• Participants: ${participantCount}\n` +
            `• Entry Fee: ₹${financialPool.entryFeeRupees}\n` +
            `• Gross Collection: ${formatINR(financialPool.grossCollectionPaise)}\n` +
            `• Platform Fee: ${formatINR(financialPool.platformFeePaise)}\n` +
            `• Total Prize Pool: ${formatINR(financialPool.prizePoolPaise)}\n\n` +
            distributionResult.distribution.map(d => `${d.position}: ${formatINR(d.amountPaise)} (${d.percentage}%)`).join('\n') +
            `\n\nOnce locked, this financial snapshot is authoritative and immutable.`;

        if (!window.confirm(confirmMsg)) return;

        setSaving(true);
        try {
            const snapshot = createFinancialSnapshot({
                competitionId: selectedCompId,
                instituteId,
                financialPool,
                distributionResult,
                distributionMode,
                remainderStrategy,
                lockedBy: userData?.name || 'admin',
                status: 'locked',
            });

            await setDoc(doc(db, 'competitions', selectedCompId), {
                financialSnapshot: snapshot,
                financialSnapshotId: snapshot.id,
                selectedStudentIds,
                entryFee: parseInt(entryFee) || 0,
                prize: financialPool.prizePoolRupees,
                isPrizeCompetition: true,
                updatedAt: new Date().toISOString(),
            }, { merge: true });

            // Audit log record
            const auditLog = createAuditRecord({
                actorId: userData?.uid || 'admin',
                actorName: userData?.name || 'Administrator',
                actorRole: 'admin',
                instituteId,
                action: AUDIT_ACTIONS.COMPETITION_UPDATED,
                category: AUDIT_CATEGORIES.PAYMENT,
                targetType: 'competition_prize',
                targetId: selectedCompId,
                severity: AUDIT_SEVERITY.HIGH,
                metadata: {
                    prizePool: financialPool.prizePoolRupees,
                    grossCollection: financialPool.grossCollectionRupees,
                    platformFee: financialPool.platformFeeRupees,
                    action: 'LOCK_PRIZE_CONFIGURATION',
                    distribution: distributionResult.distribution,
                },
            });
            await addDoc(collection(db, 'adminLogs'), auditLog);

            setIsLocked(true);
            setLockedSnapshot(snapshot);
            setSaveMsg({ type: 'success', text: '🔒 Prize configuration locked & authorized!' });
        } catch (err) {
            setSaveMsg({ type: 'error', text: 'Lock error: ' + err.message });
        }
        setSaving(false);
    };

    // Emergency Unlock with Audit Reason
    const handleEmergencyUnlock = async () => {
        const reason = window.prompt('Emergency Unlock requires an audit reason. Please explain why you are unlocking this snapshot:');
        if (!reason || !reason.trim()) {
            alert('Unlock cancelled: reason is required.');
            return;
        }

        setSaving(true);
        try {
            await setDoc(doc(db, 'competitions', selectedCompId), {
                'financialSnapshot.status': 'draft',
                updatedAt: new Date().toISOString(),
            }, { merge: true });

            const auditLog = createAuditRecord({
                actorId: userData?.uid || 'admin',
                actorName: userData?.name || 'Administrator',
                actorRole: 'admin',
                instituteId,
                action: AUDIT_ACTIONS.COMPETITION_UPDATED,
                category: AUDIT_CATEGORIES.PAYMENT,
                targetType: 'competition_prize',
                targetId: selectedCompId,
                severity: AUDIT_SEVERITY.CRITICAL,
                metadata: {
                    action: 'EMERGENCY_UNLOCK_PRIZE_SNAPSHOT',
                    reason,
                },
            });
            await addDoc(collection(db, 'adminLogs'), auditLog);

            setIsLocked(false);
            setLockedSnapshot(null);
            setSaveMsg({ type: 'success', text: 'Snapshot unlocked for editing. Reason logged in audit.' });
        } catch (err) {
            setSaveMsg({ type: 'error', text: 'Unlock error: ' + err.message });
        }
        setSaving(false);
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1280px' }}>
            <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ marginBottom: '20px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <FiArrowLeft /> Back to Dashboard
            </button>

            <div className="page-header" style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                        <h1 className="page-title">🏆 Competition Finance & Prize Distribution</h1>
                        <p className="page-subtitle">Select participants, calculate platform fees with integer-paise math, and lock authoritative prizes</p>
                    </div>
                    {isLocked && (
                        <div style={{
                            padding: '6px 14px', borderRadius: 'var(--radius-full)', background: 'rgba(16,185,129,0.15)',
                            border: '1px solid rgba(16,185,129,0.3)', color: 'var(--accent-success)', fontWeight: 800,
                            display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px'
                        }}>
                            <FiLock /> 🔒 Prize Configuration Locked
                        </div>
                    )}
                </div>
            </div>

            {/* Notification alert */}
            {saveMsg.text && (
                <div style={{
                    padding: '12px 18px', borderRadius: 'var(--radius-md)', marginBottom: '20px', fontSize: '13px', fontWeight: 700,
                    background: saveMsg.type === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
                    border: saveMsg.type === 'error' ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(16,185,129,0.3)',
                    color: saveMsg.type === 'error' ? 'var(--accent-danger)' : 'var(--accent-success)',
                }}>
                    {saveMsg.text}
                </div>
            )}

            {/* Top Summary KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-card" style={{ padding: '18px 20px', borderTop: '3px solid var(--accent-primary)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Selected Participants</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                        {participantCount}
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '18px 20px', borderTop: '3px solid #38bdf8' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Gross Collection</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#38bdf8', marginTop: '4px' }}>
                        {formatINR(financialPool.grossCollectionPaise)}
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '18px 20px', borderTop: '3px solid var(--accent-warning)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Platform Fee</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-warning)', marginTop: '4px' }}>
                        {formatINR(financialPool.platformFeePaise)}
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '18px 20px', borderTop: '3px solid var(--accent-success)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Available Prize Pool</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-success)', marginTop: '4px' }}>
                        {formatINR(financialPool.prizePoolPaise)}
                    </div>
                </div>
            </div>

            {/* 3-Column Responsive Workspace */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px', alignItems: 'start' }}>

                {/* ═══ COLUMN 1: TARGET COMPETITION & PARTICIPANTS ═══ */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiAward /> 1. Target Competition & Students
                    </h3>

                    {/* Target Competition Selector */}
                    <div className="form-group">
                        <label className="input-label">Target Competition</label>
                        <select className="input" value={selectedCompId} onChange={e => setSelectedCompId(e.target.value)} disabled={isLocked}>
                            <option value="">— Select Competition —</option>
                            {competitions.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.title || 'Untitled'} {c.financialSnapshot?.status === 'locked' ? '🔒' : ''} ({c.date || 'No Date'})
                                </option>
                            ))}
                        </select>
                    </div>

                    {!isLocked && (
                        <button
                            type="button"
                            onClick={() => setShowCreateModal(true)}
                            className="btn btn-secondary btn-sm"
                            style={{ width: '100%', marginBottom: '18px', justifyContent: 'center', color: 'var(--accent-primary)' }}>
                            <FiPlus /> + Create New Prize Competition
                        </button>
                    )}

                    <div className="form-group">
                        <label className="input-label">Entry Fee Per Student (₹)</label>
                        <input
                            type="number"
                            className="input"
                            value={entryFee}
                            onChange={e => setEntryFee(e.target.value)}
                            disabled={isLocked}
                            min="0"
                        />
                    </div>

                    {/* Custom Student Selection Search & Filters */}
                    <div style={{ marginTop: '16px', borderTop: '1px solid var(--bg-glass-border)', paddingTop: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <span style={{ fontSize: '13px', fontWeight: 800 }}>Custom Student Selection</span>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                Selected: <strong>{selectedStudentIds.length}</strong>
                            </span>
                        </div>

                        {!isLocked && (
                            <>
                                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                                    <div style={{ position: 'relative', flex: 1 }}>
                                        <FiSearch style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
                                        <input
                                            type="text"
                                            className="input input-sm"
                                            style={{ paddingLeft: '30px' }}
                                            placeholder="Search students..."
                                            value={studentSearch}
                                            onChange={e => setStudentSearch(e.target.value)}
                                        />
                                    </div>
                                    <select
                                        className="input input-sm"
                                        style={{ width: '110px' }}
                                        value={filterBatch}
                                        onChange={e => setFilterBatch(e.target.value)}>
                                        <option value="all">All Batches</option>
                                        {allBatches.map(b => (
                                            <option key={b.id} value={b.name}>{b.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                                    <button
                                        type="button"
                                        onClick={handleSelectAllFiltered}
                                        className="btn btn-secondary btn-sm"
                                        style={{ flex: 1, fontSize: '11px', justifyContent: 'center' }}>
                                        Select Filtered ({filteredStudents.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleClearAllSelected}
                                        className="btn btn-secondary btn-sm"
                                        style={{ flex: 1, fontSize: '11px', justifyContent: 'center', color: 'var(--accent-danger)' }}>
                                        Clear All
                                    </button>
                                </div>
                            </>
                        )}

                        {/* Student Row List */}
                        <div style={{
                            maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--bg-glass-border)',
                            borderRadius: 'var(--radius-md)', background: 'var(--bg-input)', padding: '4px'
                        }}>
                            {filteredStudents.length === 0 ? (
                                <div style={{ padding: '20px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
                                    No students found matching filters.
                                </div>
                            ) : (
                                filteredStudents.map(s => {
                                    const isSelected = selectedStudentIds.includes(s.id);
                                    return (
                                        <div
                                            key={s.id}
                                            onClick={() => handleToggleStudent(s.id)}
                                            style={{
                                                padding: '8px 10px', borderRadius: 'var(--radius-sm)', marginBottom: '4px',
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                                cursor: isLocked ? 'default' : 'pointer',
                                                background: isSelected ? 'rgba(59,130,246,0.12)' : 'transparent',
                                                border: isSelected ? '1px solid rgba(59,130,246,0.3)' : '1px solid transparent',
                                            }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <div style={{ color: isSelected ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                                                    {isSelected ? <FiCheckSquare size={16} /> : <FiSquare size={16} />}
                                                </div>
                                                <div className="avatar" style={{ width: '28px', height: '28px', fontSize: '11px' }}>
                                                    {s.name?.[0]?.toUpperCase()}
                                                </div>
                                                <div>
                                                    <div style={{ fontWeight: 700, fontSize: '12px' }}>{s.name}</div>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                                        {s.batch || 'No Batch'} • Best: {s.bestWpm || s.wpm || 0} WPM
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {/* ═══ COLUMN 2: FINANCIAL BREAKDOWN FLOW ═══ */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiDollarSign /> 2. Competition Finance Setup
                    </h3>

                    {/* Platform Fee Controls */}
                    <div className="form-group">
                        <label className="input-label">Platform Fee Calculation</label>
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                            <button
                                type="button"
                                onClick={() => setPlatformFeeType(PLATFORM_FEE_TYPES.PERCENTAGE)}
                                className={`btn btn-sm ${platformFeeType === PLATFORM_FEE_TYPES.PERCENTAGE ? 'btn-primary' : 'btn-secondary'}`}
                                style={{ flex: 1 }}
                                disabled={isLocked}>
                                Percentage (%)
                            </button>
                            <button
                                type="button"
                                onClick={() => setPlatformFeeType(PLATFORM_FEE_TYPES.FIXED)}
                                className={`btn btn-sm ${platformFeeType === PLATFORM_FEE_TYPES.FIXED ? 'btn-primary' : 'btn-secondary'}`}
                                style={{ flex: 1 }}
                                disabled={isLocked}>
                                Fixed (₹)
                            </button>
                        </div>
                        <input
                            type="number"
                            className="input"
                            value={platformFeeValue}
                            onChange={e => setPlatformFeeValue(e.target.value)}
                            disabled={isLocked}
                            min="0"
                            placeholder={platformFeeType === PLATFORM_FEE_TYPES.PERCENTAGE ? 'e.g. 20%' : 'e.g. ₹500'}
                        />
                    </div>

                    <div className="form-group">
                        <label className="input-label">Other Deductions (₹)</label>
                        <input
                            type="number"
                            className="input"
                            value={otherDeductions}
                            onChange={e => setOtherDeductions(e.target.value)}
                            disabled={isLocked}
                            min="0"
                        />
                    </div>

                    {/* Live Calculation Breakdown Box */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px' }}>
                        <div style={{ padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>GROSS COLLECTION</div>
                            <div style={{ fontSize: '16px', fontWeight: 800, marginTop: '2px' }}>
                                {participantCount} Students × ₹{financialPool.entryFeeRupees} = {formatINR(financialPool.grossCollectionPaise)}
                            </div>
                        </div>

                        <div style={{ padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>
                                PLATFORM FEE ({financialPool.platformFeeType === 'percentage' ? `${financialPool.platformFeeValue}%` : 'Fixed'})
                            </div>
                            <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-warning)', marginTop: '2px' }}>
                                − {formatINR(financialPool.platformFeePaise)}
                            </div>
                        </div>

                        {financialPool.otherDeductionsPaise > 0 && (
                            <div style={{ padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>OTHER DEDUCTIONS</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-danger)', marginTop: '2px' }}>
                                    − {formatINR(financialPool.otherDeductionsPaise)}
                                </div>
                            </div>
                        )}

                        <div style={{ padding: '14px', background: 'rgba(16,185,129,0.1)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16,185,129,0.3)' }}>
                            <div style={{ fontSize: '11px', color: 'var(--accent-success)', fontWeight: 800 }}>AUTHORIZED PRIZE POOL</div>
                            <div style={{ fontSize: '22px', fontWeight: 900, color: 'var(--accent-success)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                                {formatINR(financialPool.prizePoolPaise)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* ═══ COLUMN 3: PRIZE DISTRIBUTION & PREVIEW ═══ */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiAward /> 3. Prize Distribution & Lock
                    </h3>

                    {/* Mode Selector */}
                    <div className="form-group">
                        <label className="input-label">Distribution Mode</label>
                        <select className="input" value={distributionMode} onChange={e => handleModeChange(e.target.value)} disabled={isLocked}>
                            <option value={DISTRIBUTION_MODES.TOP_3}>Top 3 (50 / 30 / 20)</option>
                            <option value={DISTRIBUTION_MODES.TOP_5}>Top 5 (50 / 25 / 15 / 7 / 3)</option>
                            <option value={DISTRIBUTION_MODES.SINGLE_WINNER}>Single Winner (100%)</option>
                            <option value={DISTRIBUTION_MODES.EQUAL}>Equal Distribution</option>
                            <option value={DISTRIBUTION_MODES.CUSTOM_RANK}>Custom Percentage Split</option>
                        </select>
                    </div>

                    {/* Live Rank Table */}
                    <div style={{ marginBottom: '14px', overflowX: 'auto' }}>
                        <table className="data-table" style={{ fontSize: '12px' }}>
                            <thead>
                                <tr>
                                    <th>Rank</th>
                                    <th>%</th>
                                    <th>Prize</th>
                                    {!isLocked && distributionMode === DISTRIBUTION_MODES.CUSTOM_RANK && <th></th>}
                                </tr>
                            </thead>
                            <tbody>
                                {distributionResult.distribution.map((d, i) => (
                                    <tr key={i}>
                                        <td style={{ fontWeight: 700 }}>
                                            {i === 0 ? '🥇 1st' : i === 1 ? '🥈 2nd' : i === 2 ? '🥉 3rd' : `#${d.rank}`}
                                        </td>
                                        <td>
                                            {distributionMode === DISTRIBUTION_MODES.CUSTOM_RANK && !isLocked ? (
                                                <input
                                                    type="number"
                                                    value={d.percentage}
                                                    onChange={e => handlePercentageChange(i, e.target.value)}
                                                    style={{ width: '50px', padding: '2px 4px', fontSize: '11px' }}
                                                />
                                            ) : (
                                                `${d.percentage}%`
                                            )}
                                        </td>
                                        <td style={{ fontWeight: 800, color: 'var(--accent-success)', fontFamily: 'var(--font-mono)' }}>
                                            {formatINR(d.amountPaise)}
                                        </td>
                                        {!isLocked && distributionMode === DISTRIBUTION_MODES.CUSTOM_RANK && (
                                            <td>
                                                <button onClick={() => handleRemoveRank(i)} className="btn-icon" style={{ color: 'var(--accent-danger)' }}>
                                                    <FiTrash2 size={12} />
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {!isLocked && distributionMode === DISTRIBUTION_MODES.CUSTOM_RANK && (
                        <button onClick={handleAddRank} className="btn btn-secondary btn-sm" style={{ width: '100%', marginBottom: '14px', justifyContent: 'center' }}>
                            <FiPlus /> + Add Rank Position
                        </button>
                    )}

                    {/* Distribution Status Message */}
                    <div style={{
                        padding: '10px 12px', borderRadius: 'var(--radius-md)', marginBottom: '16px', fontSize: '12px', fontWeight: 700,
                        background: distributionResult.isValid ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                        color: distributionResult.isValid ? 'var(--accent-success)' : 'var(--accent-danger)',
                        border: distributionResult.isValid ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(239,68,68,0.3)',
                    }}>
                        {distributionResult.statusText}
                    </div>

                    {/* Big Professional Prize Preview before locking */}
                    <div style={{
                        padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-input)',
                        border: '1px solid var(--bg-glass-border)', marginBottom: '16px'
                    }}>
                        <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--rank-gold)', marginBottom: '6px' }}>
                            🏆 Prize Allocation Preview
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
                            {distributionResult.distribution.slice(0, 3).map((d, idx) => (
                                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                                    <span>{idx === 0 ? '🥇 1st Prize:' : idx === 1 ? '🥈 2nd Prize:' : '🥉 3rd Prize:'}</span>
                                    <span style={{ color: 'var(--accent-success)', fontFamily: 'var(--font-mono)' }}>{formatINR(d.amountPaise)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                        {!isLocked ? (
                            <>
                                <button onClick={handleSaveDraft} disabled={saving} className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }}>
                                    <FiSave /> Save Draft
                                </button>
                                <button
                                    onClick={handleLockPrize}
                                    disabled={saving || !validation.valid || selectedStudentIds.length === 0}
                                    className="btn btn-primary"
                                    style={{ flex: 1.3, justifyContent: 'center', background: 'var(--accent-success)' }}>
                                    <FiLock /> 🔒 Lock Prize
                                </button>
                            </>
                        ) : (
                            <button onClick={handleEmergencyUnlock} disabled={saving} className="btn btn-secondary" style={{ width: '100%', justifyContent: 'center', color: 'var(--accent-warning)' }}>
                                <FiUnlock /> Emergency Unlock
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* ═══ CREATE PRIZE COMPETITION MODAL ═══ */}
            {showCreateModal && (
                <div style={{
                    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
                }}>
                    <div className="glass-card" style={{ maxWidth: '480px', width: '100%', padding: '28px', position: 'relative' }}>
                        <button onClick={() => setShowCreateModal(false)} className="btn-icon" style={{ position: 'absolute', right: '16px', top: '16px' }}>
                            <FiX size={18} />
                        </button>

                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px', marginBottom: '16px' }}>
                            🏆 Create New Prize Competition
                        </h3>

                        <form onSubmit={handleCreateCompetition} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <div className="form-group">
                                <label className="input-label">Competition Name</label>
                                <input
                                    type="text"
                                    className="input"
                                    placeholder="e.g. Sunday Typing Championship"
                                    value={newCompForm.title}
                                    onChange={e => setNewCompForm({ ...newCompForm, title: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="form-row">
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Date</label>
                                    <input
                                        type="date"
                                        className="input"
                                        value={newCompForm.date}
                                        onChange={e => setNewCompForm({ ...newCompForm, date: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Start Time</label>
                                    <input
                                        type="time"
                                        className="input"
                                        value={newCompForm.startTime}
                                        onChange={e => setNewCompForm({ ...newCompForm, startTime: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Duration (Seconds)</label>
                                    <input
                                        type="number"
                                        className="input"
                                        value={newCompForm.duration}
                                        onChange={e => setNewCompForm({ ...newCompForm, duration: e.target.value })}
                                        min="15"
                                        max="600"
                                    />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label className="input-label">Entry Fee (₹)</label>
                                    <input
                                        type="number"
                                        className="input"
                                        value={newCompForm.entryFee}
                                        onChange={e => setNewCompForm({ ...newCompForm, entryFee: e.target.value })}
                                        min="0"
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                                <input
                                    type="checkbox"
                                    id="prizeToggle"
                                    checked={newCompForm.isPrizeCompetition}
                                    onChange={e => setNewCompForm({ ...newCompForm, isPrizeCompetition: e.target.checked })}
                                />
                                <label htmlFor="prizeToggle" style={{ fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>
                                    Prize Competition: Enabled
                                </label>
                            </div>

                            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                                <button type="button" onClick={() => setShowCreateModal(false)} className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }}>
                                    Cancel
                                </button>
                                <button type="submit" disabled={creatingComp} className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}>
                                    {creatingComp ? 'Creating...' : 'Create & Link'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
