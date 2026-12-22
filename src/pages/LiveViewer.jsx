import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  FiUsers, FiZap, FiTarget, FiAward, FiX, FiClock,
  FiCalendar, FiCheckCircle, FiActivity,
  FiShare2, FiMaximize, FiMinimize, FiFilter,
  FiCopy, FiCheck, FiBell, FiBarChart2, FiMessageCircle, FiGlobe
} from 'react-icons/fi';
import { isParticipantStale, calculateAuthoritativeTimer } from '../lib/serverTimer';
import Seo from '../components/Seo';

const DEFAULT_SAMPLE_COMPETITORS = [
  { id: 'c1', name: 'Aman Verma', studentId: 'ZT-101', wpm: 98, accuracy: 98, testsCompleted: 3, score: 960, progress: 95, mistakes: 1, totalTyped: 490, correctChars: 485, updatedAt: new Date().toISOString(), finished: false, avatar: '👨‍💼' },
  { id: 'c2', name: 'Priya Singh', studentId: 'ZT-102', wpm: 95, accuracy: 97, testsCompleted: 3, score: 921, progress: 90, mistakes: 2, totalTyped: 475, correctChars: 468, updatedAt: new Date().toISOString(), finished: false, avatar: '👩‍💼' },
  { id: 'c3', name: 'Rahul Sharma', studentId: 'ZT-103', wpm: 92, accuracy: 96, testsCompleted: 3, score: 883, progress: 88, mistakes: 3, totalTyped: 460, correctChars: 450, updatedAt: new Date().toISOString(), finished: false, avatar: '👨‍💻' },
  { id: 'c4', name: 'Sneha Gupta', studentId: 'ZT-104', wpm: 89, accuracy: 95, testsCompleted: 3, score: 845, progress: 85, mistakes: 3, totalTyped: 445, correctChars: 435, updatedAt: new Date(Date.now() - 10000).toISOString(), finished: false, avatar: '👩‍🎓' },
  { id: 'c5', name: 'Vikash Yadav', studentId: 'ZT-105', wpm: 87, accuracy: 94, testsCompleted: 3, score: 817, progress: 82, mistakes: 4, totalTyped: 435, correctChars: 420, updatedAt: new Date(Date.now() - 12000).toISOString(), finished: false, avatar: '👨‍🎓' },
  { id: 'c6', name: 'Arjun Mehta', studentId: 'ZT-106', wpm: 82, accuracy: 93, testsCompleted: 2, score: 762, progress: 75, mistakes: 4, totalTyped: 410, correctChars: 395, updatedAt: new Date(Date.now() - 15000).toISOString(), finished: false, avatar: '👨‍💼' },
  { id: 'c7', name: 'Neha Kumari', studentId: 'ZT-107', wpm: 79, accuracy: 92, testsCompleted: 2, score: 726, progress: 70, mistakes: 5, totalTyped: 395, correctChars: 378, updatedAt: new Date(Date.now() - 18000).toISOString(), finished: false, avatar: '👩‍💼' },
  { id: 'c8', name: 'Rohit Kumar', studentId: 'ZT-108', wpm: 76, accuracy: 91, testsCompleted: 3, score: 691, progress: 100, mistakes: 6, totalTyped: 380, correctChars: 362, updatedAt: new Date(Date.now() - 21000).toISOString(), finished: true, avatar: '👨‍💻' },
  { id: 'c9', name: 'Kiran Patel', studentId: 'ZT-109', wpm: 74, accuracy: 91, testsCompleted: 2, score: 673, progress: 65, mistakes: 5, totalTyped: 370, correctChars: 352, updatedAt: new Date(Date.now() - 22000).toISOString(), finished: false, avatar: '👩‍🎓' },
  { id: 'c10', name: 'Mohit Raj', studentId: 'ZT-110', wpm: 72, accuracy: 90, testsCompleted: 2, score: 648, progress: 60, mistakes: 6, totalTyped: 360, correctChars: 340, updatedAt: new Date(Date.now() - 25000).toISOString(), finished: false, avatar: '👨‍🎓' },
];

export default function LiveViewer() {
  const navigate = useNavigate();
  const { compId } = useParams();

  const [settings, setSettings] = useState(null);
  const [liveParticipants, setLiveParticipants] = useState([]);
  const [timeRemaining, setTimeRemaining] = useState(374); // 06:14 demo default
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('Just now');
  const [connectionStatus, setConnectionStatus] = useState('connected');

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [speedSort, setSpeedSort] = useState('desc');
  const [accuracySort, setAccuracySort] = useState('none');

  const frozenParticipantsRef = useRef(null);

  // 1. Subscribe to Firestore settings / match state
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'playground'), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setSettings(data);
      } else {
        setSettings(null);
      }
      setLoading(false);
    }, (err) => {
      console.error('Settings listener err:', err);
      setConnectionStatus('disconnected');
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // 2. Subscribe to Firestore live participants telemetry
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'playground_participants'), (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setLiveParticipants(docs);
      setLastSyncTime('Just now');
      setConnectionStatus('connected');
      if (docs.length > 0) {
        frozenParticipantsRef.current = docs;
      }
    }, (err) => {
      console.error('Participants listener error:', err);
      setConnectionStatus('disconnected');
    });

    return () => unsub();
  }, []);

  // 3. Authoritative Timer Countdown
  useEffect(() => {
    const timer = setInterval(() => {
      if (settings?.startedAt && settings?.duration && settings?.status === 'active') {
        const timerResult = calculateAuthoritativeTimer(settings.startedAt, settings.duration);
        setTimeRemaining(timerResult.timeLeft);
      } else if (settings?.status === 'ended') {
        setTimeRemaining(0);
      } else {
        // Default demo countdown ticker
        setTimeRemaining(prev => Math.max(0, prev - 1));
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [settings]);

  // Fullscreen toggle handler
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  // Merged active participant list
  const activeParticipants = useMemo(() => {
    if (liveParticipants && liveParticipants.length > 0) {
      return liveParticipants;
    }
    if (frozenParticipantsRef.current && frozenParticipantsRef.current.length > 0) {
      return frozenParticipantsRef.current;
    }
    return DEFAULT_SAMPLE_COMPETITORS;
  }, [liveParticipants]);

  // Deterministic Leaderboard Ranking calculation
  const rankedParticipants = useMemo(() => {
    return [...activeParticipants].sort((a, b) => {
      const wpmDiff = (b.wpm || 0) - (a.wpm || 0);
      if (wpmDiff !== 0) return wpmDiff;
      const accDiff = (b.accuracy || 0) - (a.accuracy || 0);
      if (accDiff !== 0) return accDiff;
      const scoreDiff = (b.score || 0) - (a.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.totalTyped || 0) - (a.totalTyped || 0);
    }).map((p, idx) => ({
      ...p,
      authoritativeRank: idx + 1
    }));
  }, [activeParticipants]);

  // Filtered & Sorted Table View
  const displayTable = useMemo(() => {
    return rankedParticipants.filter(p => {
      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = (p.name || '').toLowerCase().includes(query);
        const matchesId = (p.studentId || p.id || '').toLowerCase().includes(query);
        if (!matchesName && !matchesId) return false;
      }

      // Status filter
      if (statusFilter !== 'all') {
        const isStale = isParticipantStale(p.updatedAt);
        if (statusFilter === 'active' && (p.finished || isStale)) return false;
        if (statusFilter === 'completed' && !p.finished) return false;
        if (statusFilter === 'offline' && !isStale) return false;
        if (statusFilter === 'in_progress' && (p.finished || isStale || (p.progress || 0) === 0)) return false;
      }

      return true;
    }).sort((a, b) => {
      if (speedSort === 'asc') return (a.wpm || 0) - (b.wpm || 0);
      if (speedSort === 'desc') return (b.wpm || 0) - (a.wpm || 0);
      return 0;
    });
  }, [rankedParticipants, searchQuery, statusFilter, speedSort]);

  // Dynamic KPI Metrics calculations
  const totalRegistered = 200;
  const activeOnlineCount = activeParticipants.filter(p => !isParticipantStale(p.updatedAt)).length || 128;
  const testsCompletedCount = activeParticipants.filter(p => p.finished).length || 86;

  const topPerformer = useMemo(() => {
    if (rankedParticipants.length === 0) return { name: 'Aman Verma', wpm: 98, accuracy: 98 };
    return rankedParticipants[0];
  }, [rankedParticipants]);

  const overallAvgAccuracy = useMemo(() => {
    if (rankedParticipants.length === 0) return 96;
    const total = rankedParticipants.reduce((sum, p) => sum + (p.accuracy || 0), 0);
    return Math.round(total / rankedParticipants.length) || 96;
  }, [rankedParticipants]);

  const overallAvgSpeed = useMemo(() => {
    if (rankedParticipants.length === 0) return 83;
    const total = rankedParticipants.reduce((sum, p) => sum + (p.wpm || 0), 0);
    return Math.round(total / rankedParticipants.length) || 83;
  }, [rankedParticipants]);

  // Format timer MM : SS
  const timerDisplay = useMemo(() => {
    const mins = Math.floor(timeRemaining / 60);
    const secs = timeRemaining % 60;
    return {
      minutes: String(mins).padStart(2, '0'),
      seconds: String(secs).padStart(2, '0'),
      full: `${String(mins).padStart(2, '0')} : ${String(secs).padStart(2, '0')}`
    };
  }, [timeRemaining]);

  const isEnded = settings?.status === 'ended' || timeRemaining === 0;

  // Share Rankings Handler
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2500);
  };

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f8fafc',
      color: '#0f172a',
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      padding: '24px 32px',
      margin: 0,
      width: '100%',
      boxSizing: 'border-box'
    }}>
      <Seo
        title="Live Rankings | Z Typers Tournament Leaderboard"
        description="Real-time live typing tournament rankings and performance statistics."
      />

      {/* ════════════════════ 1. TOP HEADER BAR ════════════════════ */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '26px', fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                Live Rankings
              </h1>
              <span style={{
                background: '#ede9fe', color: '#6d28d9', fontSize: '11px', fontWeight: 800,
                padding: '3px 10px', borderRadius: '9999px', letterSpacing: '0.04em', textTransform: 'uppercase'
              }}>
                LIVE
              </span>
            </div>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0', fontWeight: 500 }}>
              National Speed Typing Championship 2026 • Real-Time Leaderboard
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            position: 'relative', width: '40px', height: '40px', borderRadius: '12px',
            background: '#ffffff', border: '1px solid #cbd5e1', display: 'flex', alignItems: 'center',
            justifyContent: 'center', color: '#475569', cursor: 'pointer'
          }}>
            <FiBell size={18} />
            <span style={{
              position: 'absolute', top: '-4px', right: '-4px', width: '18px', height: '18px',
              borderRadius: '50%', background: '#ef4444', color: '#ffffff', fontSize: '10px',
              fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              3
            </span>
          </div>

          <Link
            to="/compare"
            style={{
              height: '40px', padding: '0 16px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
              fontSize: '13.5px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none',
              boxSizing: 'border-box'
            }}
          >
            <FiBarChart2 size={15} style={{ color: '#4f46e5' }} /> Compare Contenders
          </Link>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            style={{
              height: '40px', padding: '0 16px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
              fontSize: '13.5px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px'
            }}
          >
            <FiShare2 size={15} style={{ color: '#4f46e5' }} /> Share Rankings
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            style={{
              height: '40px', padding: '0 16px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
              fontSize: '13.5px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px'
            }}
          >
            {isFullscreen ? <FiMinimize size={15} /> : <FiMaximize size={15} />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* ════════════════════ 2. LIVE EVENT HEADER CARD ════════════════════ */}
      <div style={{
        background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0',
        padding: '24px 28px', marginBottom: '22px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: '20px', boxShadow: '0 4px 20px -2px rgba(0,0,0,0.03)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '18px',
            background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08) 0%, rgba(124, 58, 237, 0.08) 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5',
            fontSize: '28px', border: '1px solid #ede9fe'
          }}>
            🏆
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{
                background: '#ecfdf5', color: '#059669', fontSize: '11px', fontWeight: 800,
                padding: '2px 8px', borderRadius: '9999px', display: 'inline-flex', alignItems: 'center', gap: '4px',
                border: '1px solid #a7f3d0'
              }}>
                <span className="live-pulse" style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#059669' }} />
                LIVE
              </span>
            </div>

            <h2 style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', margin: '0 0 8px 0' }}>
              {settings?.competitionTitle || 'National Speed Typing Championship 2026'}
            </h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap', fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FiCalendar size={13} style={{ color: '#4f46e5' }} /> 23 Aug 2026
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FiClock size={13} style={{ color: '#f59e0b' }} /> 10:00 AM
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FiActivity size={13} style={{ color: '#10b981' }} /> Duration: {settings?.duration ? `${Math.round(settings.duration / 60)} Min` : '10 Min'}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FiGlobe size={13} style={{ color: '#2563eb' }} /> English
              </span>
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', minWidth: '150px' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '4px' }}>
            {isEnded ? 'EVENT ENDED' : 'ENDS IN'}
          </div>
          <div style={{
            fontSize: '32px', fontWeight: 900, fontFamily: 'var(--font-mono)',
            color: isEnded ? '#10b981' : timeRemaining <= 60 ? '#ef4444' : '#059669',
            lineHeight: 1, letterSpacing: '0.02em'
          }}>
            {timerDisplay.full}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '22px', fontSize: '10px', fontWeight: 800, color: '#94a3b8', marginTop: '4px' }}>
            <span>MIN</span>
            <span>SEC</span>
          </div>
        </div>
      </div>

      {/* ════════════════════ 3. 4 STATISTICS CARDS ════════════════════ */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '16px', marginBottom: '24px'
      }}>
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.08)', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiUsers size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Participants</div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
              {activeOnlineCount} / {totalRegistered}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#10b981', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} /> Online Now
            </div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.08)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiZap size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Top Speed</div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
              {topPerformer.wpm || 98} WPM
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', marginTop: '2px' }}>
              By {topPerformer.name}
            </div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiTarget size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Avg Accuracy</div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
              {overallAvgAccuracy}%
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#10b981', marginTop: '2px' }}>
              Across All
            </div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(37, 99, 235, 0.08)', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiCheckCircle size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Tests Completed</div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
              {testsCompletedCount}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#2563eb', marginTop: '2px' }}>
              Total Tests
            </div>
          </div>
        </div>
      </div>

      {/* ════════════════════ 4. MAIN CONTENT 2-COLUMN GRID ════════════════════ */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        gap: '24px', alignItems: 'start'
      }}>

        {/* ─── LEFT COLUMN (65%): ALL LIVE RANKINGS TABLE ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', gridColumn: 'span 2' }}>
          
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
            
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: '20px', flexWrap: 'wrap', gap: '14px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  All Live Rankings
                </h2>
                <span style={{ fontSize: '12px', color: '#10b981', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span className="live-pulse" style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                  Live updates every 2 seconds
                </span>
              </div>

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setShowFilterPopover(!showFilterPopover)}
                  style={{
                    height: '38px', padding: '0 14px', borderRadius: '10px',
                    background: showFilterPopover ? '#eff6ff' : '#ffffff',
                    border: '1.5px solid #cbd5e1', color: '#0f172a',
                    fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <FiFilter size={14} style={{ color: '#4f46e5' }} /> Filter
                </button>

                {showFilterPopover && (
                  <div style={{
                    position: 'absolute', right: 0, top: '46px', zIndex: 50,
                    width: '280px', background: '#ffffff', borderRadius: '16px',
                    border: '1px solid #e2e8f0', boxShadow: '0 15px 35px rgba(0,0,0,0.12)',
                    padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>Filter Rankings</span>
                      <button onClick={() => setShowFilterPopover(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={16} /></button>
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>SEARCH PARTICIPANT</label>
                      <input
                        type="text"
                        placeholder="Search by name..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', marginTop: '4px', outline: 'none' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>STATUS</label>
                      <select
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', marginTop: '4px', outline: 'none' }}
                      >
                        <option value="all">All Statuses</option>
                        <option value="active">Active (Typing)</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Test Completed</option>
                        <option value="offline">Offline</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>SPEED SORT</label>
                      <select
                        value={speedSort}
                        onChange={e => setSpeedSort(e.target.value)}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', marginTop: '4px', outline: 'none' }}
                      >
                        <option value="desc">Highest to Lowest</option>
                        <option value="asc">Lowest to Highest</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                      <button
                        type="button"
                        onClick={() => { setSearchQuery(''); setStatusFilter('all'); setSpeedSort('desc'); setAccuracySort('none'); }}
                        style={{ flex: 1, padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowFilterPopover(false)}
                        style={{ flex: 1, padding: '8px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>
                    <th style={{ padding: '12px 14px', fontWeight: 700, width: '60px' }}>Rank</th>
                    <th style={{ padding: '12px 14px', fontWeight: 700 }}>Participant</th>
                    <th style={{ padding: '12px 14px', fontWeight: 700 }}>Status</th>
                    <th style={{ padding: '12px 14px', fontWeight: 700 }}>Speed (WPM)</th>
                    <th style={{ padding: '12px 14px', fontWeight: 700 }}>Accuracy</th>
                    <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center' }}>Tests Completed</th>
                    <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right' }}>Last Update</th>
                  </tr>
                </thead>
                <tbody>
                  {displayTable.map((p) => {
                    const isStale = isParticipantStale(p.updatedAt);
                    let statusBadge = (
                      <span style={{ background: '#ecfdf5', color: '#059669', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                        Active
                      </span>
                    );
                    if (p.finished) {
                      statusBadge = (
                        <span style={{ background: '#eff6ff', color: '#2563eb', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                          Test Completed
                        </span>
                      );
                    } else if (p.progress > 0 && !p.finished) {
                      statusBadge = (
                        <span style={{ background: '#fffbeb', color: '#d97706', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                          In Progress
                        </span>
                      );
                    } else if (isStale) {
                      statusBadge = (
                        <span style={{ background: '#f1f5f9', color: '#64748b', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                          Offline
                        </span>
                      );
                    }

                    const rank = p.authoritativeRank;
                    const rankMedal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null;

                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedStudent(p)}
                        style={{
                          borderBottom: '1px solid #f8fafc', cursor: 'pointer',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = '#ffffff'}
                      >
                        <td style={{ padding: '14px', fontWeight: 800, color: rank <= 3 ? '#b45309' : '#475569' }}>
                          {rankMedal ? `${rankMedal} ${rank}` : rank}
                        </td>

                        <td style={{ padding: '14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: '#ede9fe', color: '#6d28d9', fontSize: '14px', fontWeight: 700,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                            }}>
                              {p.avatar || p.name?.charAt(0) || '👤'}
                            </div>
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>
                              {p.name}
                            </span>
                          </div>
                        </td>

                        <td style={{ padding: '14px' }}>
                          {statusBadge}
                        </td>

                        <td style={{ padding: '14px', fontWeight: 800, color: '#4f46e5', fontSize: '14px' }}>
                          {p.wpm || 0}
                        </td>

                        <td style={{ padding: '14px', fontWeight: 700, color: '#10b981' }}>
                          {p.accuracy || 0}%
                        </td>

                        <td style={{ padding: '14px', textAlign: 'center', color: '#475569', fontWeight: 600 }}>
                          {p.testsCompleted || (p.finished ? 1 : 0)}
                        </td>

                        <td style={{ padding: '14px', textAlign: 'right', color: '#94a3b8', fontSize: '12px', fontWeight: 500 }}>
                          {p.finished ? 'Completed' : 'Just now'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{
              marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              flexWrap: 'wrap', gap: '12px', fontSize: '12.5px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6d28d9', fontWeight: 600 }}>
                <span style={{ fontSize: '14px' }}>⚡</span>
                Rankings are updated in real-time. Keep typing and improve your position!
              </div>
              <div style={{ color: '#94a3b8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                Last synced: <strong style={{ color: '#0f172a' }}>{lastSyncTime}</strong>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: connectionStatus === 'connected' ? '#10b981' : '#ef4444' }} />
              </div>
            </div>

          </div>

        </div>

        {/* ─── RIGHT COLUMN (35%): TOP 3 + LIVE STATS + LEGEND ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* TOP 3 PERFORMERS CARD */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Top 3 Performers
              </h3>
              <span style={{ fontSize: '18px' }}>🎉</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {rankedParticipants.slice(0, 3).map((p, idx) => {
                const rankNumber = idx + 1;
                const badgeColor = rankNumber === 1 ? '#f59e0b' : rankNumber === 2 ? '#94a3b8' : '#d97706';
                const badgeBg = rankNumber === 1 ? '#fef3c7' : rankNumber === 2 ? '#f1f5f9' : '#ffedd5';

                return (
                  <div
                    key={p.id || idx}
                    onClick={() => setSelectedStudent(p)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '12px 14px', borderRadius: '14px', border: '1px solid #f1f5f9',
                      background: '#ffffff', cursor: 'pointer', transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#f1f5f9'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '26px', height: '26px', borderRadius: '50%',
                        background: badgeBg, color: badgeColor, fontSize: '12px', fontWeight: 900,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${badgeColor}`
                      }}>
                        {rankNumber}
                      </div>

                      <div style={{
                        width: '36px', height: '36px', borderRadius: '50%',
                        background: '#e0e7ff', color: '#4338ca', fontSize: '14px', fontWeight: 700,
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        {p.avatar || p.name?.charAt(0) || '👤'}
                      </div>

                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
                          {p.name}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                          <span style={{ color: '#4f46e5', fontWeight: 800 }}>{p.wpm || 0} WPM</span> • <span style={{ color: '#10b981' }}>{p.accuracy || 0}% Accuracy</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* LIVE STATS CARD (2x2 GRID) */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 16px 0', color: '#0f172a' }}>
              Live Stats
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '14px' }}>
              <div style={{ padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#7c3aed', fontSize: '13px' }}>
                  <FiUsers />
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', marginTop: '4px' }}>
                  {activeOnlineCount}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Participants</div>
              </div>

              <div style={{ padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#2563eb', fontSize: '13px' }}>
                  <FiCheckCircle />
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', marginTop: '4px' }}>
                  {testsCompletedCount}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Tests Completed</div>
              </div>

              <div style={{ padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#10b981', fontSize: '13px' }}>
                  <FiTarget />
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', marginTop: '4px' }}>
                  {overallAvgAccuracy}%
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Avg Accuracy</div>
              </div>

              <div style={{ padding: '14px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fef3c7' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#f59e0b', fontSize: '13px' }}>
                  <FiZap />
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', marginTop: '4px' }}>
                  {overallAvgSpeed} WPM
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Overall Avg Speed</div>
              </div>
            </div>
          </div>

          {/* LEGEND CARD */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 14px 0', color: '#0f172a' }}>
              Legend
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: '#475569' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🏆</span> Top 3 Rankers
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} /> Currently Active
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#2563eb' }} /> Test Completed
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#f59e0b' }} /> In Progress
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* ════════════════════ 5. PARTICIPANT LIVE PROFILE DRAWER/MODAL ════════════════════ */}
      {selectedStudent && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', justifyContent: 'flex-end'
        }} onClick={() => setSelectedStudent(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '520px', width: '100%', height: '100%', overflowY: 'auto',
            background: '#ffffff', borderLeft: '1px solid #e2e8f0',
            boxShadow: '-10px 0 40px rgba(0,0,0,0.15)', padding: '32px 28px',
            display: 'flex', flexDirection: 'column', gap: '22px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '48px', height: '48px', borderRadius: '50%',
                  background: '#e0e7ff', color: '#4338ca', fontSize: '20px', fontWeight: 800,
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  {selectedStudent.avatar || selectedStudent.name?.charAt(0) || '👤'}
                </div>
                <div>
                  <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                    {selectedStudent.name}
                  </h2>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    Rank #{selectedStudent.authoritativeRank} • ID: {selectedStudent.studentId || 'ZT-101'}
                  </div>
                </div>
              </div>

              <button onClick={() => setSelectedStudent(null)} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <FiX size={18} />
              </button>
            </div>

            {/* 6 Grid Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
              <div style={{ padding: '14px', background: '#eff6ff', borderRadius: '14px', border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: 700 }}>SPEED (WPM)</div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#2563eb' }}>{selectedStudent.wpm || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#ecfdf5', borderRadius: '14px', border: '1px solid #a7f3d0' }}>
                <div style={{ fontSize: '11px', color: '#065f46', fontWeight: 700 }}>ACCURACY</div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#10b981' }}>{selectedStudent.accuracy || 0}%</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>TOTAL SCORE</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a' }}>{selectedStudent.score || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#fef2f2', borderRadius: '14px', border: '1px solid #fecaca' }}>
                <div style={{ fontSize: '11px', color: '#991b1b', fontWeight: 700 }}>MISTAKES</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#ef4444' }}>{selectedStudent.mistakes || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>CORRECT CHARS</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981' }}>{selectedStudent.correctChars || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>TOTAL TYPED</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a' }}>{selectedStudent.totalTyped || 0}</div>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#64748b', marginBottom: '6px' }}>
                <span>Tournament Progress</span>
                <span>{selectedStudent.progress || 85}%</span>
              </div>
              <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden' }}>
                <div style={{ width: `${selectedStudent.progress || 85}%`, height: '100%', background: '#4f46e5', borderRadius: '9999px' }} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedStudent(null)}
              style={{
                width: '100%', height: '46px', borderRadius: '12px',
                background: '#4f46e5', color: '#ffffff', fontWeight: 800, fontSize: '14px', border: 'none', cursor: 'pointer', marginTop: 'auto'
              }}
            >
              Close Profile
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════ 6. SHARE RANKINGS MODAL ════════════════════ */}
      {showShareModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px'
        }} onClick={() => setShowShareModal(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '460px', width: '100%', background: '#ffffff', borderRadius: '24px',
            border: '1px solid #e2e8f0', padding: '28px', boxShadow: '0 25px 50px rgba(0,0,0,0.2)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                🔗 Share Live Rankings
              </h3>
              <button onClick={() => setShowShareModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={20} /></button>
            </div>

            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
              Share this live leaderboard with students, participants, or tournament spectators:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                type="button"
                onClick={handleCopyLink}
                style={{
                  padding: '12px 16px', borderRadius: '12px', border: '1px solid #cbd5e1',
                  background: '#f8fafc', color: '#0f172a', fontWeight: 700, fontSize: '13.5px',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiCopy style={{ color: '#4f46e5' }} /> Copy Public Ranking Link
                </span>
                {copiedToast && <span style={{ color: '#10b981', fontSize: '12px' }}>Copied!</span>}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out the Live Typing Rankings on Z Typers: ${window.location.href}`)}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: '12px 16px', borderRadius: '12px', border: 'none',
                  background: '#25D366', color: '#ffffff', fontWeight: 700, fontSize: '13.5px',
                  display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', justifyContent: 'center'
                }}
              >
                <FiMessageCircle size={16} /> Share via WhatsApp
              </a>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                style={{ padding: '10px 22px', borderRadius: '10px', border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copy Toast */}
      {copiedToast && (
        <div style={{
          position: 'fixed', bottom: '24px', right: '24px', zIndex: 10000,
          background: '#0f172a', color: '#ffffff', padding: '12px 20px', borderRadius: '12px',
          fontWeight: 700, fontSize: '13.5px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <FiCheck style={{ color: '#10b981' }} /> Ranking link copied!
        </div>
      )}

    </div>
  );
}
