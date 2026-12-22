import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useStudentAuth } from '../../context/StudentAuthContext';
import StudentPortalLayout from '../../components/StudentPortalLayout';
import { FiUser, FiLock, FiShield, FiLogOut, FiCheck, FiAlertCircle } from 'react-icons/fi';

export default function StudentProfile() {
    const { student, isStudentAuthenticated, studentLogout, loading } = useStudentAuth();
    const navigate = useNavigate();

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [msg, setMsg] = useState({ type: '', text: '' });

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading...</div>;
    if (!isStudentAuthenticated) return <Navigate to="/playground" replace />;

    const handleChangePassword = async (e) => {
        e.preventDefault();
        setMsg({ type: '', text: '' });

        if (!newPassword || newPassword.length < 4) {
            setMsg({ type: 'error', text: 'New password must be at least 4 characters.' });
            return;
        }
        if (newPassword !== confirmPassword) {
            setMsg({ type: 'error', text: 'Passwords do not match.' });
            return;
        }

        setSubmitting(true);
        try {
            const changeFn = httpsCallable(functions, 'changeStudentPassword');
            await changeFn({
                targetStudentId: student.id,
                newPassword: newPassword.trim(),
            });
            setMsg({ type: 'success', text: 'Password updated successfully! Please re-login with your new password.' });
            setNewPassword('');
            setConfirmPassword('');
            setTimeout(() => {
                studentLogout();
                navigate('/playground');
            }, 2000);
        } catch (err) {
            console.error('Error changing password:', err);
            setMsg({ type: 'error', text: err.message || 'Failed to update password.' });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <StudentPortalLayout>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
                {/* Account Details Card */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiUser style={{ color: 'var(--accent-primary)' }} /> Student Information
                    </h3>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Full Name</span>
                            <span style={{ fontWeight: 700 }}>{student?.name}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Student ID / Roll No</span>
                            <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{student?.studentId || student?.id}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Assigned Batch</span>
                            <span style={{ fontWeight: 700 }}>{student?.batch || 'General'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--bg-glass-border)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Account Status</span>
                            <span style={{ fontWeight: 700, color: 'var(--accent-success)' }}>● Active</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Authentication</span>
                            <span style={{ fontWeight: 600, fontSize: '12px', color: 'var(--accent-primary)' }}>🔒 PBKDF2 Salted Hash</span>
                        </div>
                    </div>
                </div>

                {/* Secure Password Update Card */}
                <div className="glass-card" style={{ padding: '24px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiLock style={{ color: 'var(--accent-warning)' }} /> Change Password
                    </h3>

                    {msg.text && (
                        <div style={{
                            padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '12px', marginBottom: '16px',
                            display: 'flex', alignItems: 'center', gap: '8px',
                            background: msg.type === 'success' ? 'rgba(5,150,105,0.15)' : 'rgba(239,68,68,0.15)',
                            color: msg.type === 'success' ? 'var(--accent-success)' : 'var(--accent-danger)',
                            border: `1px solid ${msg.type === 'success' ? 'rgba(5,150,105,0.3)' : 'rgba(239,68,68,0.3)'}`
                        }}>
                            {msg.type === 'success' ? <FiCheck /> : <FiAlertCircle />} {msg.text}
                        </div>
                    )}

                    <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div className="form-group">
                            <label className="input-label" style={{ fontSize: '12px' }}>New Password</label>
                            <input
                                type="password"
                                className="input"
                                placeholder="Enter new password"
                                value={newPassword}
                                onChange={e => setNewPassword(e.target.value)}
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="input-label" style={{ fontSize: '12px' }}>Confirm New Password</label>
                            <input
                                type="password"
                                className="input"
                                placeholder="Re-enter new password"
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                required
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="btn btn-primary"
                            style={{ marginTop: '8px', justifyContent: 'center' }}>
                            {submitting ? 'Updating...' : 'Update Password Securely'}
                        </button>
                    </form>
                </div>
            </div>
        </StudentPortalLayout>
    );
}
