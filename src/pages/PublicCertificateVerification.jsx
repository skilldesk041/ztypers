import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { sanitizePublicCertificateData, isValidCertificateId } from '../lib/certificateEngine';
import { FiCheckCircle, FiXCircle, FiAward, FiZap, FiTarget, FiCalendar, FiPrinter, FiShield, FiArrowLeft } from 'react-icons/fi';

export default function PublicCertificateVerification() {
    const { certificateId } = useParams();
    const [certData, setCertData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!certificateId) {
            setLoading(false);
            return;
        }

        const verifyCert = async () => {
            setLoading(true);
            setError(null);

            if (!isValidCertificateId(certificateId)) {
                setError('Invalid certificate identifier format.');
                setLoading(false);
                return;
            }

            try {
                const q = query(
                    collection(db, 'winners'),
                    where('certificateId', '==', certificateId.trim().toUpperCase())
                );
                const snap = await getDocs(q);

                if (snap.empty) {
                    // Also check if certificate was stored under winner document id
                    const fallbackQ = query(
                        collection(db, 'winners'),
                        where('certificate_id', '==', certificateId.trim().toUpperCase())
                    );
                    const fallbackSnap = await getDocs(fallbackQ);
                    if (fallbackSnap.empty) {
                        setError('No official record found for this certificate ID.');
                    } else {
                        const raw = fallbackSnap.docs[0].data();
                        setCertData(sanitizePublicCertificateData(raw));
                    }
                } else {
                    const raw = snap.docs[0].data();
                    setCertData(sanitizePublicCertificateData(raw));
                }
            } catch (err) {
                console.error('Certificate lookup error:', err);
                setError('Failed to verify certificate.');
            } finally {
                setLoading(false);
            }
        };

        verifyCert();
    }, [certificateId]);

    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="page-container fade-in" style={{ maxWidth: '800px', paddingTop: '30px' }}>
            <div className="no-print" style={{ marginBottom: '20px' }}>
                <Link to="/winners" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <FiArrowLeft /> Hall of Fame
                </Link>
            </div>

            {loading ? (
                <div className="glass-card" style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Verifying certificate authenticity against official ledger...
                </div>
            ) : error || !certData ? (
                <div className="glass-card" style={{ padding: '50px', textAlign: 'center', border: '1px solid var(--accent-danger)' }}>
                    <FiXCircle size={54} style={{ color: 'var(--accent-danger)', marginBottom: '16px' }} />
                    <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '22px', marginBottom: '8px' }}>
                        Certificate Not Verified
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '20px' }}>
                        {error || 'This certificate identifier could not be verified in the Z Typers database.'}
                    </p>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: 'var(--text-muted)' }}>
                        Certificate Ref: {certificateId}
                    </div>
                </div>
            ) : (
                <div>
                    {/* Verification Status Banner */}
                    <div className="glass-card no-print" style={{
                        padding: '16px 20px', marginBottom: '24px',
                        background: certData.isValid ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                        border: certData.isValid ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(239,68,68,0.3)',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {certData.isValid ? (
                                <FiCheckCircle size={24} style={{ color: 'var(--accent-success)' }} />
                            ) : (
                                <FiXCircle size={24} style={{ color: 'var(--accent-danger)' }} />
                            )}
                            <div>
                                <div style={{ fontWeight: 800, fontSize: '14px', color: certData.isValid ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                                    {certData.isValid ? '✓ OFFICIALLY VERIFIED CERTIFICATE' : '🚫 CERTIFICATE REVOKED'}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                    Tamper-Proof Verification Record
                                </div>
                            </div>
                        </div>

                        <button onClick={handlePrint} className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <FiPrinter /> Print / Save Certificate
                        </button>
                    </div>

                    {/* Official Certificate Presentation Canvas */}
                    <div className="glass-card printable-card" style={{
                        padding: '40px', background: '#fff', color: '#0f172a',
                        border: '3px double #cbd5e1', borderRadius: '16px', position: 'relative', overflow: 'hidden'
                    }}>
                        {/* Decorative Gold Header Bar */}
                        <div style={{ height: '6px', background: 'linear-gradient(90deg, #d97706, #f59e0b, #d97706)', position: 'absolute', top: 0, left: 0, right: 0 }} />

                        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
                            <div style={{ fontSize: '13px', fontWeight: 800, color: '#7c3aed', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '4px' }}>
                                {certData.instituteName || 'Z TYPERS ACADEMY'}
                            </div>
                            <h1 style={{ fontFamily: 'Georgia, serif', fontSize: '28px', fontWeight: 700, margin: '8px 0', color: '#0f172a' }}>
                                Certificate of Excellence
                            </h1>
                            <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
                                This is proudly presented in recognition of outstanding typing achievement
                            </p>
                        </div>

                        {/* Recipient Name */}
                        <div style={{ textAlign: 'center', margin: '28px 0', borderBottom: '2px solid #e2e8f0', paddingBottom: '16px' }}>
                            <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>
                                Awarded to
                            </div>
                            <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)', color: '#0f172a' }}>
                                {certData.studentNameSnapshot}
                            </div>
                        </div>

                        {/* Tournament & Rank Description */}
                        <div style={{ textAlign: 'center', fontSize: '14px', lineHeight: 1.6, color: '#334155', marginBottom: '28px' }}>
                            for securing <strong style={{ color: '#b45309' }}>
                                {certData.rank === 1 ? '🥇 1st Place (Champion)' : certData.rank === 2 ? '🥈 2nd Place' : certData.rank === 3 ? '🥉 3rd Place' : `Rank #${certData.rank}`}
                            </strong> in the official <strong style={{ color: '#0f172a' }}>{certData.competitionTitle}</strong> tournament.
                        </div>

                        {/* Performance Score Matrix */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '32px' }}>
                            <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>SPEED</div>
                                <div style={{ fontSize: '20px', fontWeight: 800, color: '#2563eb', fontFamily: 'var(--font-mono)' }}>
                                    {certData.wpm} <span style={{ fontSize: '12px' }}>WPM</span>
                                </div>
                            </div>
                            <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>ACCURACY</div>
                                <div style={{ fontSize: '20px', fontWeight: 800, color: '#16a34a', fontFamily: 'var(--font-mono)' }}>
                                    {certData.accuracy}%
                                </div>
                            </div>
                            <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>FINAL SCORE</div>
                                <div style={{ fontSize: '20px', fontWeight: 800, color: '#b45309', fontFamily: 'var(--font-mono)' }}>
                                    {certData.score}
                                </div>
                            </div>
                        </div>

                        {/* Footer & Signature Bar */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '20px', fontSize: '12px' }}>
                            <div>
                                <div style={{ fontSize: '10px', color: '#64748b', textTransform: 'uppercase' }}>Issue Date</div>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                    {certData.resultDate ? new Date(certData.resultDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Official Ledger'}
                                </div>
                            </div>

                            <div style={{ textAlign: 'center' }}>
                                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 800, color: '#2563eb', letterSpacing: '1px' }}>
                                    {certData.certificateId}
                                </div>
                                <div style={{ fontSize: '10px', color: '#64748b' }}>Verification ID</div>
                            </div>

                            <div style={{ textAlign: 'right' }}>
                                <div style={{ height: '24px', borderBottom: '1px solid #94a3b8', width: '120px', marginBottom: '4px' }} />
                                <div style={{ fontSize: '10px', color: '#64748b', textTransform: 'uppercase' }}>Authorized Official</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
