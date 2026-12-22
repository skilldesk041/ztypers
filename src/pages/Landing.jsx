import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { doc, onSnapshot, collection, addDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { FiZap, FiAward, FiShield, FiRadio, FiBarChart2, FiUsers, FiType, FiArrowRight, FiUserPlus, FiActivity, FiCalendar, FiX, FiCheckCircle, FiUser, FiPhone, FiMail } from 'react-icons/fi';

// Animated counter hook
function useCounter(target, duration = 1800) {
    const [value, setValue] = useState(0);
    const ref = useRef(null);
    useEffect(() => {
        let start = 0;
        const step = target / (duration / 16);
        const timer = setInterval(() => {
            start += step;
            if (start >= target) { setValue(target); clearInterval(timer); }
            else setValue(Math.floor(start));
        }, 16);
        return () => clearInterval(timer);
    }, [target, duration]);
    return value;
}

function Counter({ value, suffix = '' }) {
    const count = useCounter(typeof value === 'number' ? value : 0);
    if (typeof value !== 'number') return <span>{value}</span>;
    return <span>{count.toLocaleString()}{suffix}</span>;
}

import Seo from '../components/Seo';

export default function Landing() {
    const { user, isAdmin } = useAuth();
    const adminMode = user && isAdmin && isAdmin();
    const [isLiveNow, setIsLiveNow] = useState(false);
    const [nextEvent, setNextEvent] = useState(null);
    const [showEnrollModal, setShowEnrollModal] = useState(false);
    const [enrollForm, setEnrollForm] = useState({ name: '', phone: '', email: '', city: '', currentSpeed: '', preferredLevel: 'beginner' });
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const handleEnrollSubmit = async (e) => {
        e.preventDefault();
        if (!enrollForm.name || !enrollForm.phone) {
            alert('Please fill in your Name and Phone Number.');
            return;
        }
        setSubmitting(true);
        try {
            await addDoc(collection(db, 'enrollments'), {
                name: enrollForm.name.trim(),
                phone: enrollForm.phone.trim(),
                email: enrollForm.email.trim(),
                city: enrollForm.city.trim(),
                currentSpeed: parseInt(enrollForm.currentSpeed) || 0,
                preferredLevel: enrollForm.preferredLevel,
                status: 'new',
                createdAt: new Date().toISOString(),
            });
            setSubmitted(true);
        } catch (err) {
            alert('Enrollment error: ' + err.message);
        }
        setSubmitting(false);
    };

    // Check for live match
    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'settings', 'playground'), snap => {
            if (snap.exists()) {
                const s = snap.data();
                setIsLiveNow(s.status === 'active' || s.status === 'countdown');
            }
        });
        return () => unsub();
    }, []);

    // Get next upcoming event
    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'events'), snap => {
            const now = Date.now();
            const upcoming = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .filter(e => {
                    if (e.published === false || e.status === 'completed' || e.status === 'cancelled' || !e.eventDate) return false;
                    const eventMs = new Date(`${e.eventDate}T${e.eventTime || '00:00'}`).getTime();
                    return !isNaN(eventMs) && eventMs >= now - 30 * 60 * 1000;
                })
                .sort((a, b) => new Date(`${a.eventDate}T${a.eventTime || '00:00'}`).getTime() - new Date(`${b.eventDate}T${b.eventTime || '00:00'}`).getTime());
            setNextEvent(upcoming[0] || null);
        });
        return () => unsub();
    }, []);

    return (
        <div style={{ minHeight: '100vh' }}>
            <Seo />
            {/* ── Brand strip ── */}
            <div style={{
                background: 'var(--accent-gradient)', padding: '10px 24px', textAlign: 'center',
                fontSize: '13px', fontWeight: 700, color: '#fff', letterSpacing: '0.3px',
            }}>
                🏆 India's Smartest Live Typing Competition &amp; Institute Management Platform
            </div>

            {/* ── Hero ── */}
            <section style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                textAlign: 'center', padding: '80px 24px 60px',
            }}>
                <div className="badge badge-active" style={{ marginBottom: '24px', fontSize: '13px', padding: '8px 16px' }}>
                    ⚡ Real-Time · Anti-Cheat · Transparent Rankings
                </div>
                <h1 style={{
                    fontFamily: 'var(--font-display)', fontSize: 'clamp(36px, 7vw, 68px)', fontWeight: 900,
                    lineHeight: 1.1, marginBottom: '24px', maxWidth: '820px',
                }}>
                    <span style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                        Type Fast.
                    </span>
                    <br />
                    <span>Compete Live.</span>
                    <br />
                    <span style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                        Win Big.
                    </span>
                </h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '17px', maxWidth: '600px', lineHeight: 1.7, marginBottom: '40px' }}>
                    Real-time typing competitions with live rankings, instant analytics, and transparent scoring —
                    India's most trusted institute management platform.
                </p>

                {/* Live Match Indicator */}
                {isLiveNow && (
                    <Link to="/live" style={{
                        display: 'inline-flex', alignItems: 'center', gap: '8px',
                        padding: '10px 24px', borderRadius: 'var(--radius-full)',
                        background: 'rgba(239,68,68,0.1)', border: '2px solid rgba(239,68,68,0.4)',
                        color: '#ef4444', fontWeight: 800, fontSize: '14px', textDecoration: 'none',
                        marginBottom: '20px', animation: 'pulse 2s infinite',
                    }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444', animation: 'pulse 1.5s infinite' }} />
                        🔴 LIVE NOW — Watch Competition
                    </Link>
                )}

                {/* CTA Buttons */}
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
                    <button
                        onClick={() => setShowEnrollModal(true)}
                        className="btn btn-lg"
                        style={{
                            fontSize: '16px', background: 'linear-gradient(135deg, #10b981, #059669)',
                            color: '#fff', border: 'none', padding: '14px 32px',
                            borderRadius: 'var(--radius-full)', fontWeight: 800,
                            display: 'inline-flex', alignItems: 'center', gap: '8px',
                            boxShadow: '0 4px 20px rgba(16,185,129,0.35)', cursor: 'pointer'
                        }}
                    >
                        <FiUserPlus size={20} /> Enroll Now
                    </button>
                    <Link to="/live" className="btn btn-secondary btn-lg" style={{ fontSize: '16px', display: 'inline-flex', alignItems: 'center', gap: '8px', borderRadius: 'var(--radius-full)' }}>
                        <FiRadio size={18} style={{ color: isLiveNow ? '#ef4444' : 'inherit' }} /> Watch Live
                    </Link>
                    <Link to="/practice" className="btn btn-primary btn-lg" style={{ fontSize: '16px', borderRadius: 'var(--radius-full)' }}>
                        <FiType size={18} /> Start Practicing
                    </Link>
                    {adminMode && (
                        <Link to="/admin" className="btn btn-lg" style={{
                            fontSize: '16px', background: 'linear-gradient(135deg, #7c3aed, #6d28d9)',
                            color: '#fff', border: 'none', padding: '14px 28px',
                            borderRadius: 'var(--radius-full)', fontWeight: 700,
                            display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none',
                        }}>
                            <FiActivity size={18} /> Admin Dashboard
                        </Link>
                    )}
                </div>

                {/* Animated Stats */}
                <div style={{ display: 'flex', gap: '20px', marginTop: '60px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    {[
                        { value: 10000, label: 'Active Typists', suffix: '+' },
                        { value: 500, label: 'Competitions', suffix: '+' },
                        { value: '₹5L+', label: 'Prizes Given', suffix: '' },
                        { value: '99.9%', label: 'Uptime', suffix: '' },
                    ].map((s, i) => (
                        <div key={i} className="glass-card" style={{ padding: '16px 28px', textAlign: 'center', animation: `fadeIn 0.5s ease ${i * 0.1}s both` }}>
                            <div className="stat-value" style={{ fontSize: '26px', background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                                {typeof s.value === 'number'
                                    ? <>{s.value >= 1000 ? <Counter value={s.value} /> : <Counter value={s.value} />}{s.suffix}</>
                                    : s.value}
                            </div>
                            <div className="stat-label">{s.label}</div>
                        </div>
                    ))}
                </div>

                {/* Next Event Card */}
                {nextEvent && !adminMode && (
                    <div className="glass-card" style={{
                        marginTop: '32px', maxWidth: '600px', marginLeft: 'auto', marginRight: 'auto',
                        display: 'flex', alignItems: 'center', gap: '16px', padding: '18px 24px',
                        border: '1px solid rgba(251,191,36,0.3)',
                        background: 'linear-gradient(135deg, rgba(251,191,36,0.05), transparent)',
                    }}>
                        <div style={{
                            width: '48px', height: '48px', borderRadius: 'var(--radius-md)',
                            background: 'rgba(251,191,36,0.15)', color: '#f59e0b',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                            <FiCalendar size={22} />
                        </div>
                        <div style={{ flex: 1, textAlign: 'left' }}>
                            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--rank-gold)', textTransform: 'uppercase', marginBottom: '2px' }}>⏳ Next Competition</div>
                            <div style={{ fontWeight: 800, fontSize: '15px' }}>{nextEvent.title}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                {nextEvent.eventDate} {nextEvent.eventTime ? `at ${nextEvent.eventTime}` : ''} • ₹{nextEvent.prize || 0} Prize
                            </div>
                        </div>
                        <Link to={`/events?register=${nextEvent.id}`} className="btn btn-sm btn-primary" style={{ flexShrink: 0, background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', padding: '8px 16px', color: '#fff', fontWeight: 700 }}>
                            <FiUserPlus style={{ marginRight: '4px' }} /> Enroll Now <FiArrowRight style={{ marginLeft: '4px' }} />
                        </Link>
                    </div>
                )}
            </section>

            {/* ── Features ── */}
            <section style={{ padding: '60px 24px', background: 'var(--bg-glass)', borderTop: '1px solid var(--bg-glass-border)', borderBottom: '1px solid var(--bg-glass-border)' }}>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '32px', fontWeight: 800, textAlign: 'center', marginBottom: '40px' }}>
                    Why <span style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Z Typers</span>?
                </h2>
                <div className="grid-3" style={{ maxWidth: '1100px', margin: '0 auto' }}>
                    {[
                        { icon: <FiZap size={24} />, title: 'Real-Time Engine', desc: 'Live WPM, accuracy tracking, and instant rank updates during competition.' },
                        { icon: <FiShield size={24} />, title: 'Anti-Cheat System', desc: 'Copy-paste detection, keystroke logging, and typing rhythm analysis.' },
                        { icon: <FiAward size={24} />, title: 'Transparent Ranking', desc: 'Score = WPM × Accuracy. Full audit trail for disputes.' },
                        { icon: <FiBarChart2 size={24} />, title: 'Deep Analytics', desc: 'Word-level error tracking and detailed performance breakdown.' },
                        { icon: <FiUsers size={24} />, title: 'Compare Students', desc: 'Side-by-side comparison with speed and accuracy graphs.' },
                        { icon: <FiRadio size={24} />, title: 'Live Viewer', desc: 'Anyone can watch live rankings — no login needed!' },
                    ].map((f, i) => (
                        <div key={i} className="glass-card" style={{ animation: `fadeIn 0.4s ease ${i * 0.08}s both` }}>
                            <div style={{ color: 'var(--accent-primary)', marginBottom: '12px' }}>{f.icon}</div>
                            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, marginBottom: '6px' }}>{f.title}</h3>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.6 }}>{f.desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* ── Institute Band ── */}
            <section style={{
                padding: '48px 24px', textAlign: 'center',
                background: 'linear-gradient(135deg, rgba(37,99,235,0.06), rgba(124,58,237,0.06))',
            }}>
                <div style={{ maxWidth: '700px', margin: '0 auto' }}>
                    <div style={{ fontSize: '40px', marginBottom: '16px' }}>🏫</div>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 800, marginBottom: '16px' }}>
                        Built for Institutes &amp; Coaching Centres
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '24px' }}>
                        Manage students, batches, competitions, and performance analytics — all in one place.
                        The complete digital solution for typing institutes across India.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
                        {['📊 Analytics', '👨‍🎓 Student Management', '🏆 Live Competitions', '📋 Session History', '🎯 Achievement System'].map((t, i) => (
                            <span key={i} style={{
                                padding: '8px 16px', borderRadius: 'var(--radius-full)', fontSize: '13px',
                                fontWeight: 600, background: 'var(--bg-card)', border: '1px solid var(--bg-glass-border)',
                            }}>{t}</span>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── CTA ── */}
            <section style={{ padding: '60px 24px', textAlign: 'center' }}>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '28px', fontWeight: 800, marginBottom: '16px' }}>
                    Ready to test your typing speed?
                </h2>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
                    No registration needed! Start practicing right now, or enroll for competitions.
                </p>
                <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button onClick={() => setShowEnrollModal(true)} className="btn btn-lg" style={{ fontSize: '16px', padding: '16px 40px', background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff', border: 'none', borderRadius: 'var(--radius-full)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <FiUserPlus /> Enroll Now
                    </button>
                    <Link to="/practice" className="btn btn-primary btn-lg" style={{ fontSize: '16px', padding: '16px 40px' }}>
                        Start Typing Now <FiArrowRight />
                    </Link>
                </div>
            </section>

            {/* ════════════════════ STUDENT ENROLLMENT MODAL ════════════════════ */}
            {showEnrollModal && (
                <div className="modal-overlay" onClick={() => setShowEnrollModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{
                        maxWidth: '540px', width: '100%', maxHeight: '90vh', overflowY: 'auto',
                        background: 'var(--bg-glass)', backdropFilter: 'blur(24px)',
                        border: '1px solid var(--bg-glass-border)', borderRadius: '24px',
                        padding: '32px', boxShadow: '0 25px 60px rgba(0,0,0,0.35)'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <div>
                                <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '22px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    📝 Student Enrollment
                                </h2>
                                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                                    Submit your details to join competitions & get your Student Login ID
                                </p>
                            </div>
                            <button onClick={() => setShowEnrollModal(false)} className="btn-icon"><FiX size={20} /></button>
                        </div>

                        {submitted ? (
                            <div style={{ textAlign: 'center', padding: '24px 12px' }}>
                                <div style={{ fontSize: '64px', marginBottom: '12px' }}>🎉</div>
                                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '24px', fontWeight: 800, color: 'var(--accent-success)', marginBottom: '8px' }}>
                                    Enrollment Submitted Successfully!
                                </h3>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.6, marginBottom: '20px' }}>
                                    Thank you, <strong>{enrollForm.name}</strong>! Your application has been sent directly to the Admin.
                                    Admin will review your application in the <strong>Enrollment Manager</strong> and assign your official Student ID & Password.
                                </p>
                                <button onClick={() => { setSubmitted(false); setShowEnrollModal(false); }} className="btn btn-primary" style={{ width: '100%' }}>
                                    Done / Close
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleEnrollSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                <div className="form-group">
                                    <label className="input-label" style={{ fontWeight: 700 }}>Full Name *</label>
                                    <input
                                        type="text"
                                        required
                                        className="input"
                                        placeholder="e.g. Rahul Sharma"
                                        value={enrollForm.name}
                                        onChange={e => setEnrollForm(p => ({ ...p, name: e.target.value }))}
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                                    <div className="form-group">
                                        <label className="input-label" style={{ fontWeight: 700 }}>Phone Number *</label>
                                        <input
                                            type="tel"
                                            required
                                            className="input"
                                            placeholder="10-digit mobile number"
                                            value={enrollForm.phone}
                                            onChange={e => setEnrollForm(p => ({ ...p, phone: e.target.value }))}
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="input-label" style={{ fontWeight: 700 }}>Email Address</label>
                                        <input
                                            type="email"
                                            className="input"
                                            placeholder="yourname@gmail.com"
                                            value={enrollForm.email}
                                            onChange={e => setEnrollForm(p => ({ ...p, email: e.target.value }))}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                                    <div className="form-group">
                                        <label className="input-label" style={{ fontWeight: 700 }}>City / Institute</label>
                                        <input
                                            type="text"
                                            className="input"
                                            placeholder="e.g. Delhi / Apex Academy"
                                            value={enrollForm.city}
                                            onChange={e => setEnrollForm(p => ({ ...p, city: e.target.value }))}
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="input-label" style={{ fontWeight: 700 }}>Current Speed (WPM)</label>
                                        <input
                                            type="number"
                                            className="input"
                                            placeholder="e.g. 35"
                                            value={enrollForm.currentSpeed}
                                            onChange={e => setEnrollForm(p => ({ ...p, currentSpeed: e.target.value }))}
                                        />
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label className="input-label" style={{ fontWeight: 700 }}>Preferred Level / Goal</label>
                                    <select
                                        className="input"
                                        value={enrollForm.preferredLevel}
                                        onChange={e => setEnrollForm(p => ({ ...p, preferredLevel: e.target.value }))}
                                    >
                                        <option value="beginner">Beginner (&lt; 30 WPM)</option>
                                        <option value="intermediate">Intermediate (30 - 60 WPM)</option>
                                        <option value="advanced">Advanced (60+ WPM)</option>
                                        <option value="competition">Championship Competitor</option>
                                    </select>
                                </div>

                                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                                    <button type="button" onClick={() => setShowEnrollModal(false)} className="btn btn-secondary">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={submitting} className="btn btn-primary" style={{
                                        background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', padding: '12px 28px', fontWeight: 800
                                    }}>
                                        {submitting ? 'Submitting...' : 'Submit Enrollment Application'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* ── Footer ── */}
            <footer style={{ textAlign: 'center', padding: '24px', borderTop: '1px solid var(--bg-glass-border)', color: 'var(--text-muted)', fontSize: '13px' }}>
                <div style={{ display: 'none' }}>
                    <h2>Best Typing Competition Platform India</h2>
                    <p>Z Typers by Vinkal Prajapati is the top choice for typing institutes and students to practice and compete. Keywords: Vinkal Prajapati, Typing Speed Test, WPM, India Typing Competition.</p>
                </div>
                <p>© 2026 Z Typers · Built with ❤️ by <Link to="/about" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }} aria-label="Visit About Developer Vinkal Prajapati">Vinkal Prajapati</Link></p>
                <p style={{ marginTop: '4px', fontSize: '11px', fontWeight: 600 }}>
                    🏆 India's Smartest Live Typing Competition & Institute Management Platform
                </p>
                <p style={{ marginTop: '8px', fontSize: '10px', color: 'var(--text-muted)', opacity: 0.6, fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.5px' }}>
                    v2.2.0 · Build 2026.03.07 · Developed by Vinkal Prajapati
                </p>
            </footer>
        </div>
    );
}
