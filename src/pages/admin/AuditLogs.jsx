import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, limit, onSnapshot, doc, setDoc, addDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
    AUDIT_CATEGORIES, AUDIT_SEVERITY, AUDIT_ACTIONS, createAuditRecord
} from '../../lib/auditLogger';
import {
    FiArrowLeft, FiShield, FiFilter, FiSearch, FiCheckCircle, FiAlertTriangle,
    FiLock, FiClock, FiUserX, FiUserCheck, FiZap, FiSlash, FiEye
} from 'react-icons/fi';

export default function AuditLogs() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('ALL');
    const [severityFilter, setSeverityFilter] = useState('ALL');

    const instituteId = userData?.instituteId || '';

    useEffect(() => {
        if (!instituteId) { setLoading(false); return; }

        const q = query(
            collection(db, 'adminLogs'),
            where('instituteId', '==', instituteId),
            limit(300)
        );

        const unsub = onSnapshot(q, snap => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
            setLogs(data);
            setLoading(false);
        }, err => {
            console.error('Error fetching audit logs:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [instituteId]);

    // KPI Metrics
    const kpis = useMemo(() => {
        const securityEvents = logs.filter(l => l.category === AUDIT_CATEGORIES.SECURITY || l.severity === AUDIT_SEVERITY.HIGH || l.severity === AUDIT_SEVERITY.CRITICAL);
        const failedLogins = logs.filter(l => l.action === AUDIT_ACTIONS.FAILED_LOGIN);
        const criticalActions = logs.filter(l => l.severity === AUDIT_SEVERITY.CRITICAL || l.action === AUDIT_ACTIONS.DISQUALIFICATION);

        return {
            totalEvents: logs.length,
            securityFlags: securityEvents.length,
            failedLogins: failedLogins.length,
            criticalActions: criticalActions.length,
        };
    }, [logs]);

    // Filtered logs
    const filtered = logs.filter(l => {
        const queryText = search.toLowerCase();
        const matchesSearch = (l.actorName || l.adminId || '').toLowerCase().includes(queryText) ||
            (l.targetId || l.participantId || '').toLowerCase().includes(queryText) ||
            (l.action || '').toLowerCase().includes(queryText) ||
            (l.category || '').toLowerCase().includes(queryText);

        const matchesCat = categoryFilter === 'ALL' || l.category === categoryFilter;
        const matchesSev = severityFilter === 'ALL' || l.severity === severityFilter;

        return matchesSearch && matchesCat && matchesSev;
    });

    const getSeverityBadge = (sev = AUDIT_SEVERITY.LOW) => {
        if (sev === AUDIT_SEVERITY.CRITICAL) {
            return <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(220,38,38,0.2)', color: '#dc2626', fontSize: '10px', fontWeight: 800 }}>CRITICAL</span>;
        }
        if (sev === AUDIT_SEVERITY.HIGH) {
            return <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(239,68,68,0.15)', color: 'var(--accent-danger)', fontSize: '10px', fontWeight: 800 }}>HIGH</span>;
        }
        if (sev === AUDIT_SEVERITY.MEDIUM) {
            return <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(245,158,11,0.15)', color: 'var(--accent-warning)', fontSize: '10px', fontWeight: 800 }}>MEDIUM</span>;
        }
        return <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'rgba(100,116,139,0.15)', color: 'var(--text-muted)', fontSize: '10px', fontWeight: 800 }}>LOW</span>;
    };

    // Quick Security Action: Adjudicate or Log
    const handleQuickSecurityAction = async (targetStudentId, actionType, notes) => {
        if (!window.confirm(`Perform ${actionType} on ${targetStudentId}?`)) return;

        try {
            const auditEntry = createAuditRecord({
                actorId: userData?.uid || 'admin',
                actorName: userData?.name || 'Administrator',
                actorRole: 'admin',
                instituteId,
                action: actionType,
                category: AUDIT_CATEGORIES.SECURITY,
                targetType: 'student',
                targetId: targetStudentId,
                severity: actionType === AUDIT_ACTIONS.DISQUALIFICATION ? AUDIT_SEVERITY.HIGH : AUDIT_SEVERITY.MEDIUM,
                metadata: { notes, timestamp: new Date().toISOString() },
            });

            await addDoc(collection(db, 'adminLogs'), auditEntry);
            alert(`Security action ${actionType} recorded.`);
        } catch (err) {
            alert('Error recording action: ' + err.message);
        }
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1200px' }}>
            <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ marginBottom: '20px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <FiArrowLeft /> Back to Dashboard
            </button>

            <div className="page-header" style={{ marginBottom: '24px' }}>
                <h1 className="page-title">🛡️ Security Center & Immutable Audit Logs</h1>
                <p className="page-subtitle">Centralized chronological security feed, anti-cheat adjudication, and tamper-proof administrative trail</p>
            </div>

            {/* KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '24px' }}>
                <div className="glass-card" style={{ padding: '16px 20px', borderTop: '3px solid var(--accent-primary)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>Total Audit Events</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                        {kpis.totalEvents}
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '16px 20px', borderTop: '3px solid var(--accent-warning)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>Security / Anti-Cheat Flags</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-warning)', marginTop: '4px' }}>
                        {kpis.securityFlags}
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '16px 20px', borderTop: '3px solid #38bdf8' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>Failed Login Attempts</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#38bdf8', marginTop: '4px' }}>
                        {kpis.failedLogins}
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '16px 20px', borderTop: '3px solid var(--accent-danger)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>Critical Actions</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-danger)', marginTop: '4px' }}>
                        {kpis.criticalActions}
                    </div>
                </div>
            </div>

            {/* Filter Controls Bar */}
            <div className="glass-card" style={{ marginBottom: '20px', padding: '16px 20px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1', minWidth: '220px' }}>
                    <FiSearch size={15} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                        type="text"
                        className="input"
                        placeholder="Search actor, target ID, or action..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        style={{ paddingLeft: '38px', fontSize: '13px' }}
                    />
                </div>

                {/* Category Filter */}
                <select className="input" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} style={{ width: 'auto', fontSize: '13px' }}>
                    <option value="ALL">All Categories</option>
                    {Object.values(AUDIT_CATEGORIES).map(c => (
                        <option key={c} value={c}>{c}</option>
                    ))}
                </select>

                {/* Severity Filter */}
                <select className="input" value={severityFilter} onChange={e => setSeverityFilter(e.target.value)} style={{ width: 'auto', fontSize: '13px' }}>
                    <option value="ALL">All Severities</option>
                    {Object.values(AUDIT_SEVERITY).map(s => (
                        <option key={s} value={s}>{s}</option>
                    ))}
                </select>
            </div>

            {/* Logs Table (Append-Only) */}
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                {loading ? (
                    <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading security audit logs...</div>
                ) : filtered.length === 0 ? (
                    <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                        No audit records match the current filters.
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Timestamp</th>
                                    <th>Severity</th>
                                    <th>Category</th>
                                    <th>Action</th>
                                    <th>Actor</th>
                                    <th>Target</th>
                                    <th>Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map(l => (
                                    <tr key={l.id}>
                                        <td style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)' }}>
                                            {l.timestamp ? new Date(l.timestamp).toLocaleString() : '—'}
                                        </td>
                                        <td>{getSeverityBadge(l.severity)}</td>
                                        <td>
                                            <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-primary)' }}>
                                                {l.category || 'SECURITY'}
                                            </span>
                                        </td>
                                        <td style={{ fontWeight: 700, fontSize: '13px' }}>
                                            {l.action}
                                        </td>
                                        <td style={{ fontSize: '12px' }}>
                                            <strong>{l.actorName || l.adminId || 'System'}</strong>
                                            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{l.actorRole || 'admin'}</div>
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-secondary)' }}>
                                            {l.targetId || l.participantId || '—'}
                                        </td>
                                        <td style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '280px' }}>
                                            {l.metadata?.notes || l.notes || (l.metadata ? JSON.stringify(l.metadata).slice(0, 50) : '—')}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
