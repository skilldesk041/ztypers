import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, limit, onSnapshot, doc, updateDoc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
    PAYMENT_STATES, PRIZE_PAYOUT_STATES, canTransitionPrize, reconcilePaymentsAndEnrollments
} from '../../lib/paymentLifecycle';
import {
    FiArrowLeft, FiDollarSign, FiAward, FiCreditCard, FiDownload, FiCheckCircle,
    FiAlertTriangle, FiSearch, FiFilter, FiRefreshCw, FiPrinter, FiShield, FiX
} from 'react-icons/fi';

export default function FinanceManager() {
    const navigate = useNavigate();
    const { userData, institute } = useAuth();
    const [events, setEvents] = useState([]);
    const [winners, setWinners] = useState([]);
    const [payments, setPayments] = useState([]);
    const [enrollments, setEnrollments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [tab, setTab] = useState('payments'); // payments | prizes | reconciliation | receipts
    const [paymentFilter, setPaymentFilter] = useState('all');
    const [receiptTarget, setReceiptTarget] = useState(null);

    const instituteId = userData?.instituteId || '';

    useEffect(() => {
        if (!instituteId) { setLoading(false); return; }

        const qWinners = query(collection(db, 'winners'), where('instituteId', '==', instituteId), limit(100));
        const qEvents = query(collection(db, 'events'), where('instituteId', '==', instituteId), limit(50));
        const qEnroll = query(collection(db, 'event_enrollments'), where('instituteId', '==', instituteId), limit(200));
        const qPayments = query(collection(db, 'institutes', instituteId, 'payments'), limit(200));

        const unsub1 = onSnapshot(qWinners, snap => {
            setWinners(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        const unsub2 = onSnapshot(qEvents, snap => {
            setEvents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        const unsub3 = onSnapshot(qEnroll, snap => {
            setEnrollments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        const unsub4 = onSnapshot(qPayments, snap => {
            setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        }, () => setLoading(false));

        return () => { unsub1(); unsub2(); unsub3(); unsub4(); };
    }, [instituteId]);

    // Financial totals
    const totalPrizeDistributed = winners.reduce((acc, curr) => acc + (Number(curr.prize) || 0), 0);
    const totalEnrollmentRevenue = enrollments.reduce((acc, curr) => acc + (Number(curr.amount) || Number(curr.fee) || 0), 0);

    // Reconciliation Analysis
    const reconciliationReport = useMemo(() => {
        return reconcilePaymentsAndEnrollments({ payments, enrollments });
    }, [payments, enrollments]);

    // Update Prize Payout Status
    const handlePrizeStatusChange = async (winner, nextStatus) => {
        const currentStatus = winner.paymentStatus || PRIZE_PAYOUT_STATES.PENDING;
        if (!canTransitionPrize(currentStatus, nextStatus)) {
            alert(`Cannot transition prize status from "${currentStatus}" to "${nextStatus}".`);
            return;
        }

        try {
            await updateDoc(doc(db, 'winners', winner.id), {
                paymentStatus: nextStatus,
                paidAt: nextStatus === PRIZE_PAYOUT_STATES.PAID ? new Date().toISOString() : null,
                updatedAt: new Date().toISOString(),
            });
        } catch (err) {
            alert('Error: ' + err.message);
        }
    };

    const filteredPayments = payments.filter(p => {
        const matchesSearch = (p.paymentId || p.orderId || '').toLowerCase().includes(search.toLowerCase()) ||
            (p.receipt || '').toLowerCase().includes(search.toLowerCase());
        const status = p.status === 'success' ? PAYMENT_STATES.PAID : p.status;
        const matchesFilter = paymentFilter === 'all' || status === paymentFilter;
        return matchesSearch && matchesFilter;
    });

    const printReceipt = (receipt) => {
        window.print();
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '1200px' }}>
            {/* Printable Receipt Modal */}
            {receiptTarget && (
                <div className="modal-overlay no-print-backdrop" onClick={() => setReceiptTarget(null)}>
                    <div className="modal printable-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px', background: '#fff', color: '#0f172a', padding: '30px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '14px', marginBottom: '16px' }}>
                            <div>
                                <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0, color: '#0f172a' }}>{institute?.name || 'Z Typers Academy'}</h2>
                                <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>Official Payment Receipt</p>
                            </div>
                            <button onClick={() => setReceiptTarget(null)} className="no-print btn-icon"><FiX /></button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', marginBottom: '20px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Receipt Ref:</span>
                                <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{receiptTarget.receipt || receiptTarget.orderId}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Payment ID:</span>
                                <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{receiptTarget.paymentId || '—'}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Date:</span>
                                <span>{receiptTarget.createdAt ? new Date(receiptTarget.createdAt).toLocaleString() : new Date().toLocaleString()}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Status:</span>
                                <span style={{ fontWeight: 800, color: '#16a34a' }}>✓ PAID / VERIFIED</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                                <span style={{ fontWeight: 800 }}>Total Amount:</span>
                                <span style={{ fontWeight: 800, fontSize: '18px', color: '#16a34a' }}>₹{receiptTarget.amount}</span>
                            </div>
                        </div>

                        <div className="no-print" style={{ display: 'flex', gap: '8px' }}>
                            <button onClick={() => printReceipt(receiptTarget)} className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}>
                                <FiPrinter /> Print Receipt
                            </button>
                            <button onClick={() => setReceiptTarget(null)} className="btn btn-secondary">Close</button>
                        </div>
                    </div>
                </div>
            )}

            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <button onClick={() => navigate('/admin')} className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <FiArrowLeft /> Back to Dashboard
                </button>
            </div>

            <div className="page-header no-print" style={{ marginBottom: '24px' }}>
                <h1 className="page-title">💰 Professional Finance, Payments & Reconciliation</h1>
                <p className="page-subtitle">Authoritative payment logs, prize payout lifecycle, and automated reconciliation audit</p>
            </div>

            {/* Financial Overview Cards */}
            <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-card" style={{ padding: '20px', borderTop: '3px solid var(--accent-success)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Total Distributed Prizes</div>
                    <div style={{ fontSize: '28px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-success)', marginTop: '4px' }}>
                        ₹{totalPrizeDistributed.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Across {winners.length} awarded winners
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '20px', borderTop: '3px solid var(--accent-primary)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Enrollment Fee Revenue</div>
                    <div style={{ fontSize: '28px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)', marginTop: '4px' }}>
                        ₹{totalEnrollmentRevenue.toLocaleString()}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {enrollments.length} total event registrations
                    </div>
                </div>

                <div className="glass-card" style={{ padding: '20px', borderTop: reconciliationReport.isClean ? '3px solid var(--accent-success)' : '3px solid var(--accent-danger)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Reconciliation Status</div>
                    <div style={{ fontSize: '28px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: reconciliationReport.isClean ? 'var(--accent-success)' : 'var(--accent-danger)', marginTop: '4px' }}>
                        {reconciliationReport.isClean ? '0 Anomalies' : `${reconciliationReport.anomalyCount} Flagged`}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {reconciliationReport.isClean ? 'All payments & enrollments matched' : 'Requires admin attention'}
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="no-print" style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'var(--bg-glass)', padding: '4px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--bg-glass-border)', flexWrap: 'wrap' }}>
                {[
                    ['payments', '💳 Payment Records'],
                    ['prizes', '🏆 Prize Payouts'],
                    ['reconciliation', `🔍 Reconciliation Audit (${reconciliationReport.anomalyCount})`],
                ].map(([key, label]) => (
                    <button key={key} onClick={() => setTab(key)}
                        style={{
                            flex: 1, padding: '10px 14px', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer',
                            fontWeight: 700, fontSize: '12px', transition: 'all 0.2s ease', minWidth: '130px',
                            background: tab === key ? 'var(--accent-gradient)' : 'transparent',
                            color: tab === key ? '#fff' : 'var(--text-secondary)',
                        }}>
                        {label}
                    </button>
                ))}
            </div>

            {/* ── 1. PAYMENTS TAB ── */}
            {tab === 'payments' && (
                <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--bg-glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '220px' }}>
                            <FiSearch style={{ color: 'var(--text-muted)' }} />
                            <input
                                type="text"
                                className="input"
                                placeholder="Search payment ID or order ID..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                style={{ border: 'none', background: 'transparent' }}
                            />
                        </div>

                        <div style={{ display: 'flex', gap: '6px' }}>
                            {[['all', 'All'], [PAYMENT_STATES.PAID, 'Paid'], [PAYMENT_STATES.PENDING, 'Pending'], [PAYMENT_STATES.FAILED, 'Failed']].map(([k, label]) => (
                                <button
                                    key={k}
                                    onClick={() => setPaymentFilter(k)}
                                    className={`btn btn-sm ${paymentFilter === k ? 'btn-primary' : 'btn-secondary'}`}
                                    style={{ fontSize: '11px', padding: '4px 10px', borderRadius: 'var(--radius-full)' }}>
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {loading ? (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading payments...</div>
                    ) : filteredPayments.length === 0 ? (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                            No payment records found.
                        </div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Order ID</th>
                                        <th>Payment ID</th>
                                        <th>Amount</th>
                                        <th>Status</th>
                                        <th>Date</th>
                                        <th style={{ textAlign: 'right' }}>Receipt</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredPayments.map(p => {
                                        const isPaid = p.status === 'success' || p.status === PAYMENT_STATES.PAID;
                                        return (
                                            <tr key={p.id}>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{p.orderId || p.id}</td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--accent-primary)', fontWeight: 700 }}>
                                                    {p.paymentId || '—'}
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--accent-success)' }}>
                                                    ₹{p.amount}
                                                </td>
                                                <td>
                                                    <span style={{
                                                        padding: '3px 8px', borderRadius: 'var(--radius-full)', fontSize: '11px', fontWeight: 700,
                                                        background: isPaid ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                                                        color: isPaid ? 'var(--accent-success)' : 'var(--accent-danger)',
                                                    }}>
                                                        {isPaid ? '✓ PAID' : p.status}
                                                    </span>
                                                </td>
                                                <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                                    {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'Recent'}
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    {isPaid && (
                                                        <button onClick={() => setReceiptTarget(p)} className="btn btn-sm btn-secondary" title="View Receipt">
                                                            <FiDownload size={12} /> Receipt
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* ── 2. PRIZE PAYOUTS TAB ── */}
            {tab === 'prizes' && (
                <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--bg-glass-border)' }}>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700 }}>
                            🏆 Tournament Winner Prize Payout Management
                        </h3>
                    </div>

                    {winners.length === 0 ? (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                            No awarded winners found yet.
                        </div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Winner Name</th>
                                        <th>Student ID</th>
                                        <th>Rank</th>
                                        <th>Prize Amount</th>
                                        <th>Payout Status</th>
                                        <th style={{ textAlign: 'right' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {winners.map(w => {
                                        const pStatus = w.paymentStatus || PRIZE_PAYOUT_STATES.PENDING;
                                        return (
                                            <tr key={w.id}>
                                                <td style={{ fontWeight: 700 }}>{w.studentName || w.name}</td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--accent-primary)' }}>{w.studentId || '—'}</td>
                                                <td style={{ fontWeight: 800, color: 'var(--rank-gold)' }}>#{w.rank || 1}</td>
                                                <td style={{ fontWeight: 800, color: 'var(--accent-success)', fontFamily: 'var(--font-mono)' }}>
                                                    ₹{w.prize || 0}
                                                </td>
                                                <td>
                                                    <span style={{
                                                        padding: '3px 8px', borderRadius: 'var(--radius-full)', fontSize: '11px', fontWeight: 700,
                                                        background: pStatus === PRIZE_PAYOUT_STATES.PAID ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                                                        color: pStatus === PRIZE_PAYOUT_STATES.PAID ? 'var(--accent-success)' : 'var(--accent-warning)',
                                                    }}>
                                                        {pStatus.toUpperCase()}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                                                        {pStatus === PRIZE_PAYOUT_STATES.PENDING && (
                                                            <button onClick={() => handlePrizeStatusChange(w, PRIZE_PAYOUT_STATES.APPROVED)} className="btn btn-sm btn-primary">
                                                                Approve
                                                            </button>
                                                        )}
                                                        {pStatus === PRIZE_PAYOUT_STATES.APPROVED && (
                                                            <button onClick={() => handlePrizeStatusChange(w, PRIZE_PAYOUT_STATES.PAID)} className="btn btn-sm btn-primary" style={{ background: 'var(--accent-success)' }}>
                                                                Mark Paid
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* ── 3. RECONCILIATION AUDIT TAB ── */}
            {tab === 'reconciliation' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 800, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiShield style={{ color: 'var(--accent-primary)' }} /> Financial Integrity & Reconciliation Audit
                    </h3>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
                        Cross-references raw payment gateway records against verified student event enrollments to flag anomalies:
                    </p>

                    {reconciliationReport.isClean ? (
                        <div style={{ padding: '30px', textAlign: 'center', background: 'rgba(16,185,129,0.1)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16,185,129,0.3)' }}>
                            <div style={{ fontSize: '32px', marginBottom: '8px' }}>🎉</div>
                            <div style={{ fontWeight: 800, color: 'var(--accent-success)', fontSize: '16px' }}>100% Financial Reconciliation Matched</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                                All verified payments have matching confirmed enrollments and zero duplicate records.
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {reconciliationReport.anomalies.map((anom, idx) => (
                                <div key={idx} style={{
                                    padding: '14px 18px', borderRadius: 'var(--radius-md)', background: 'var(--bg-input)',
                                    border: anom.severity === 'CRITICAL' ? '1px solid var(--accent-danger)' : '1px solid var(--accent-warning)',
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                                }}>
                                    <div>
                                        <span style={{
                                            padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: '10px', fontWeight: 800,
                                            background: anom.severity === 'CRITICAL' ? 'rgba(239,68,68,0.2)' : 'rgba(245,158,11,0.2)',
                                            color: anom.severity === 'CRITICAL' ? 'var(--accent-danger)' : 'var(--accent-warning)',
                                            marginRight: '8px'
                                        }}>
                                            {anom.type}
                                        </span>
                                        <span style={{ fontSize: '13px', fontWeight: 600 }}>{anom.description}</span>
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                        Ref: {anom.identifier}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
