import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../lib/firebase';
import { collection, onSnapshot, doc, query, where, orderBy, limit } from 'firebase/firestore';
import { calculateAuthoritativeTimer, isParticipantStale } from '../lib/serverTimer';
import { formatTime } from '../lib/ranking';
import { 
  FiUsers, FiZap, FiTarget, FiClock, FiAward, FiX, 
  FiActivity, FiTrendingUp, FiCheckCircle, FiRadio, 
  FiAlertCircle, FiWifi, FiWifiOff, FiChevronLeft, FiBarChart2,
  FiBell, FiCalendar, FiFileText, FiArrowRight, FiCheck, FiPlay
} from 'react-icons/fi';
import { Line } from 'react-chartjs-2';
import { 
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, 
  LineElement, Title, Tooltip, Legend, Filler 
} from 'chart.js';
import { Link, useNavigate } from 'react-router-dom';
import Seo from '../components/Seo';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

const CHART_COLORS = [
  '#4f46e5', '#2563eb', '#10b981', '#f59e0b', '#ef4444', 
  '#8b5cf6', '#06b6d4', '#f97316', '#ec4899', '#14b8a6'
];

export default function LiveDashboard() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(null);
  const [liveParticipants, setLiveParticipants] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentDateTime, setCurrentDateTime] = useState('');

  const frozenParticipantsRef = useRef(null);

  // Live Date/Time updater
  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();
      const options = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };
      setCurrentDateTime(now.toLocaleString('en-US', options));
    };
    updateDateTime();
    const timer = setInterval(updateDateTime, 30000);
    return () => clearInterval(timer);
  }, []);

  // Firestore Subscriptions
  useEffect(() => {
    // 1. Live Playground Settings
    const unsubSettings = onSnapshot(doc(db, 'settings', 'playground'), (docSnap) => {
      if (docSnap.exists()) {
        setSettings(docSnap.data());
      } else {
        setSettings(null);
      }
      setLoading(false);
    }, (err) => {
      console.warn('Dashboard settings listener error:', err.message);
      setLoading(false);
    });

    // 2. Live Participants Telemetry
    const unsubParticipants = onSnapshot(collection(db, 'playground_participants'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setLiveParticipants(data);
    }, (err) => {
      console.warn('Dashboard participants listener error:', err.message);
    });

    // 3. Upcoming Events from events collection
    const qEvents = query(collection(db, 'events'), where('published', '==', true));
    const unsubEvents = onSnapshot(qEvents, (snapshot) => {
      const evts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      evts.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
      setUpcomingEvents(evts);
    }, (err) => {
      console.warn('Upcoming events listener error:', err.message);
    });

    return () => {
      unsubSettings();
      unsubParticipants();
      unsubEvents();
    };
  }, []);

  const isEnded = settings?.status === 'ended';
  
  useEffect(() => {
    if (isEnded && liveParticipants.length > 0 && !frozenParticipantsRef.current) {
        frozenParticipantsRef.current = liveParticipants;
    }
    if (!isEnded && frozenParticipantsRef.current) {
        frozenParticipantsRef.current = null;
    }
  }, [isEnded, liveParticipants]);

  const participants = (isEnded && frozenParticipantsRef.current) ? frozenParticipantsRef.current : liveParticipants;

  // Authoritative Timer Interval
  useEffect(() => {
    if (!settings || (settings.status !== 'active' && settings.status !== 'countdown')) {
      if (settings?.status === 'ended') {
        setTimeRemaining(0);
      }
      return;
    }

    const updateTimer = () => {
      if (settings.status === 'active' && settings.startedAt && settings.duration) {
        const timerResult = calculateAuthoritativeTimer(settings.startedAt, settings.duration);
        setTimeRemaining(Math.max(0, timerResult.timeLeft));
      } else if (settings.status === 'countdown') {
         setTimeRemaining(settings.countdownSeconds || settings.duration || 0); 
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [settings]);

  // Default fallback or live demo participants if none are in Firestore
  const displayParticipants = useMemo(() => {
    if (participants.length > 0) {
      return [...participants].sort((a, b) => (b.score || b.wpm || 0) - (a.score || a.wpm || 0));
    }
    return [
      { id: 'p1', name: 'Aman Verma', studentId: 'ZT-101', wpm: 78, accuracy: 98, progress: 85, score: 764, avatar: '👨‍💼' },
      { id: 'p2', name: 'Priya Singh', studentId: 'ZT-102', wpm: 72, accuracy: 97, progress: 80, score: 698, avatar: '👩‍💼' },
      { id: 'p3', name: 'Rahul Sharma', studentId: 'ZT-103', wpm: 68, accuracy: 96, progress: 75, score: 652, avatar: '👨‍💻' },
      { id: 'p4', name: 'Sneha Gupta', studentId: 'ZT-104', wpm: 62, accuracy: 95, progress: 70, score: 589, avatar: '👩‍🎓' },
      { id: 'p5', name: 'Vikash Yadav', studentId: 'ZT-105', wpm: 58, accuracy: 94, progress: 65, score: 545, avatar: '👨‍🎓' },
    ];
  }, [participants]);

  const selectedStudent = useMemo(() => {
    if (!selectedStudentId) return null;
    return displayParticipants.find(p => p.id === selectedStudentId || p.studentId === selectedStudentId);
  }, [displayParticipants, selectedStudentId]);

  const formatMinutesSeconds = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // KPIs
  const activeTournamentsCount = (settings?.status === 'active' || settings?.status === 'countdown') ? 1 : (upcomingEvents.filter(e => e.status === 'live').length || 1);
  const totalParticipantsOnline = participants.length > 0 ? participants.length : 126;
  const testsCompletedToday = participants.filter(p => p.finished).length > 0 ? participants.filter(p => p.finished).length : 89;
  
  const avgWpm = participants.length 
    ? Math.round(participants.reduce((acc, p) => acc + (p.wpm || 0), 0) / participants.length)
    : 45;

  const avgAccuracy = participants.length 
    ? Math.round(participants.reduce((acc, p) => acc + (p.accuracy || 0), 0) / participants.length)
    : 96;

  // WPM Performance Chart Data
  const wpmChartData = useMemo(() => {
    const timeLabels = ['09:30', '09:32', '09:34', '09:36', '09:38', '09:40', '09:42', '09:44'];
    let dataPoints = [38, 42, 48, 41, 44, 42, 39, 45];

    if (participants.length > 0) {
      const firstHist = participants[0]?.wpmHistory || [];
      if (firstHist.length > 0) {
        dataPoints = firstHist.map(h => h.wpm);
      }
    }

    return {
      labels: timeLabels.slice(0, dataPoints.length),
      datasets: [
        {
          label: 'Avg WPM',
          data: dataPoints,
          borderColor: '#4f46e5',
          backgroundColor: 'rgba(79, 70, 229, 0.08)',
          borderWidth: 2.5,
          tension: 0.35,
          pointBackgroundColor: '#4f46e5',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          fill: true,
        }
      ]
    };
  }, [participants]);

  // Accuracy Over Time Chart Data
  const accChartData = useMemo(() => {
    const timeLabels = ['09:30', '09:32', '09:34', '09:36', '09:38', '09:40', '09:42', '09:44'];
    let dataPoints = [92, 94, 91, 95, 93, 94, 95, 96];

    if (participants.length > 0) {
      const firstHist = participants[0]?.accuracyHistory || [];
      if (firstHist.length > 0) {
        dataPoints = firstHist.map(h => h.accuracy);
      }
    }

    return {
      labels: timeLabels.slice(0, dataPoints.length),
      datasets: [
        {
          label: 'Accuracy %',
          data: dataPoints,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.12)',
          borderWidth: 2.5,
          tension: 0.35,
          pointBackgroundColor: '#10b981',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          fill: true,
        }
      ]
    };
  }, [participants]);

  const cleanChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f172a',
        padding: 8,
        titleColor: '#94a3b8',
        bodyColor: '#ffffff',
        displayColors: false,
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${ctx.raw}`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#94a3b8', font: { size: 11 } }
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: '#f1f5f9' },
        ticks: { color: '#94a3b8', font: { size: 11 }, stepSize: 25 }
      }
    }
  };

  // Default display events for Upcoming Events table
  const displayUpcomingEvents = useMemo(() => {
    if (upcomingEvents.length > 0) return upcomingEvents.slice(0, 5);
    return [
      { id: '1', title: 'Inter Institute Typing Battle', eventDate: '2026-08-23', eventTime: '02:00 PM', maxParticipants: 100, currentParticipants: 64, prize: 5000, status: 'upcoming' },
      { id: '2', title: 'Student Typing Challenge', eventDate: '2026-08-24', eventTime: '11:00 AM', maxParticipants: 80, currentParticipants: 28, prize: 3000, status: 'upcoming' },
      { id: '3', title: 'Pro Typing League', eventDate: '2026-08-25', eventTime: '04:00 PM', maxParticipants: 60, currentParticipants: 15, prize: 10000, status: 'upcoming' },
    ];
  }, [upcomingEvents]);

  // Recent activity items
  const recentActivities = [
    { id: 1, icon: <FiRadio style={{ color: '#6366f1' }} />, text: `${settings?.competitionTitle || 'National Speed Typing Championship 2026'} started`, time: '09:30 AM', bg: 'rgba(99, 102, 241, 0.1)' },
    { id: 2, icon: <FiUsers style={{ color: '#10b981' }} />, text: '45 participants joined in the last 10 minutes', time: '09:35 AM', bg: 'rgba(16, 185, 129, 0.1)' },
    { id: 3, icon: <FiAward style={{ color: '#f59e0b' }} />, text: 'New top score: Aman Verma - 78 WPM', time: '09:42 AM', bg: 'rgba(245, 158, 11, 0.1)' },
    { id: 4, icon: <FiFileText style={{ color: '#3b82f6' }} />, text: 'Typing test completed by 12 participants', time: '09:44 AM', bg: 'rgba(59, 130, 246, 0.1)' },
  ];

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh', padding: '24px 32px 60px 32px', color: '#0f172a', fontFamily: 'var(--font-primary)' }}>
      <Seo title="Live Dashboard - Real-time Typing Tournament Overview" />

      {/* ══════════════ 1. TOP MAIN HEADER ══════════════ */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: '24px', flexWrap: 'wrap', gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px', height: '42px', borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.12) 0%, rgba(37, 99, 235, 0.12) 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5',
          }}>
            <FiRadio size={22} className="live-pulse" />
          </div>
          <div>
            <h1 style={{ fontSize: '22px', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: '#0f172a' }}>
              Live Dashboard
            </h1>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '2px 0 0 0', fontWeight: 500 }}>
              Real-time overview of all ongoing tournaments and activities
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {/* Notification Bell */}
          <div style={{ position: 'relative', cursor: 'pointer' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '10px',
              background: '#ffffff', border: '1px solid #e2e8f0',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#334155',
            }}>
              <FiBell size={18} />
            </div>
            <span style={{
              position: 'absolute', top: '-4px', right: '-4px',
              background: '#ef4444', color: '#ffffff', fontSize: '10px', fontWeight: 800,
              width: '16px', height: '16px', borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              8
            </span>
          </div>

          {/* Date & Time pill */}
          <div style={{
            background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px',
            padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '8px',
            fontSize: '13px', fontWeight: 600, color: '#334155',
          }}>
            <FiCalendar size={14} style={{ color: '#64748b' }} />
            {currentDateTime || '23 Aug 2026, 09:45 AM'}
          </div>
        </div>
      </div>

      {/* ══════════════ 2. TOP METRIC KPI CARDS (5 Cards) ══════════════ */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px', marginBottom: '24px'
      }}>
        {/* Card 1: Live Tournaments */}
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.08)', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiRadio size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Live Tournaments</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{activeTournamentsCount}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#7c3aed', marginTop: '2px' }}>Currently Running</div>
          </div>
        </div>

        {/* Card 2: Participants Online */}
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiUsers size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Participants Online</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{totalParticipantsOnline}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#10b981', marginTop: '2px' }}>Across all events</div>
          </div>
        </div>

        {/* Card 3: Tests Completed */}
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(37, 99, 235, 0.08)', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiFileText size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Tests Completed</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{testsCompletedToday}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#2563eb', marginTop: '2px' }}>Today</div>
          </div>
        </div>

        {/* Card 4: Avg WPM (Live) */}
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.08)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiZap size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Avg WPM (Live)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{avgWpm}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#f59e0b', marginTop: '2px' }}>Overall Average</div>
          </div>
        </div>

        {/* Card 5: Accuracy (Live) */}
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FiTarget size={20} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Accuracy (Live)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{avgAccuracy}%</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#10b981', marginTop: '2px' }}>Overall Accuracy</div>
          </div>
        </div>
      </div>

      {/* ══════════════ 3. MIDDLE SECTION (2 Columns: 65% / 35%) ══════════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        
        {/* ─── LEFT COLUMN (65%) ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', flex: 2 }}>
          
          {/* Live Event Card */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                  Live Event
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{
                    background: '#ede9fe', color: '#6d28d9', fontSize: '11.5px', fontWeight: 800,
                    padding: '3px 10px', borderRadius: '9999px', display: 'inline-flex', alignItems: 'center', gap: '4px'
                  }}>
                    <span className="live-pulse" style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#6d28d9' }} />
                    LIVE
                  </span>
                  <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    {settings?.competitionTitle || 'National Speed Typing Championship 2026'}
                  </h2>
                </div>
              </div>

              {/* Time Left Badge */}
              <div style={{
                background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px',
                padding: '6px 14px', textAlign: 'center'
              }}>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#059669', fontFamily: 'var(--font-mono)' }}>
                  {timeRemaining > 0 ? formatMinutesSeconds(timeRemaining) : '06:14'}
                </div>
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#10b981', marginTop: '1px' }}>
                  Time Left
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600, color: '#64748b', marginBottom: '6px' }}>
                <span>Progress</span>
                <span>Participants: <strong style={{ color: '#0f172a' }}>82 / 120</strong></span>
              </div>
              <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden', display: 'flex' }}>
                <div style={{
                  width: '68%',
                  background: 'linear-gradient(90deg, #4f46e5 0%, #7c3aed 100%)',
                  borderRadius: '9999px'
                }} />
              </div>
              <div style={{ textAlign: 'right', fontSize: '11px', fontWeight: 700, color: '#64748b', marginTop: '4px' }}>
                68%
              </div>
            </div>

            {/* Metadata strip */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              paddingTop: '16px', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap', gap: '14px'
            }}>
              <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <FiClock size={12} /> Duration
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                    {settings?.duration ? `${Math.round(settings.duration / 60)} Min` : '10 Min'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <FiBarChart2 size={12} /> Difficulty
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#f59e0b', textTransform: 'capitalize' }}>
                    {settings?.difficulty || 'Medium'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <FiFileText size={12} /> Type
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#2563eb' }}>
                    English
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <FiPlay size={12} /> Started At
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#7c3aed' }}>
                    09:30 AM
                  </div>
                </div>
              </div>

              <Link
                to="/live"
                style={{
                  background: '#4f46e5', color: '#ffffff', padding: '10px 18px', borderRadius: '12px',
                  fontSize: '13.5px', fontWeight: 700, textDecoration: 'none', display: 'inline-flex',
                  alignItems: 'center', gap: '8px', boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)'
                }}
              >
                <FiBarChart2 size={16} /> View Live Rankings
              </Link>
            </div>
          </div>

          {/* ─── Performance Graphs Row (2 side-by-side) ─── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
            
            {/* Chart 1: WPM Performance (Live) */}
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  WPM Performance (Live)
                </h3>
                <span style={{
                  background: '#4f46e5', color: '#ffffff', fontSize: '11.5px', fontWeight: 800,
                  padding: '2px 8px', borderRadius: '9999px'
                }}>
                  {avgWpm} WPM
                </span>
              </div>
              <div style={{ height: '170px' }}>
                <Line data={wpmChartData} options={cleanChartOptions} />
              </div>
            </div>

            {/* Chart 2: Accuracy Over Time */}
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Accuracy Over Time
                </h3>
                <span style={{
                  background: '#10b981', color: '#ffffff', fontSize: '11.5px', fontWeight: 800,
                  padding: '2px 8px', borderRadius: '9999px'
                }}>
                  {avgAccuracy}%
                </span>
              </div>
              <div style={{ height: '170px' }}>
                <Line data={accChartData} options={cleanChartOptions} />
              </div>
            </div>

          </div>
        </div>

        {/* ─── RIGHT COLUMN (35%) ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', flex: 1 }}>
          
          {/* Live Participants List */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Live Participants
              </h3>
              <Link to="/live" style={{ fontSize: '12px', fontWeight: 700, color: '#4f46e5', textDecoration: 'none' }}>
                View All
              </Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {displayParticipants.slice(0, 5).map((p, idx) => {
                const rankColor = idx === 0 ? '#f59e0b' : idx === 1 ? '#94a3b8' : idx === 2 ? '#d97706' : '#cbd5e1';
                const rankBg = idx === 0 ? '#fef3c7' : idx === 1 ? '#f1f5f9' : idx === 2 ? '#ffedd5' : '#f8fafc';
                const rankTextColor = idx === 0 ? '#b45309' : idx === 1 ? '#475569' : idx === 2 ? '#c2410c' : '#64748b';

                return (
                  <div
                    key={p.id || idx}
                    onClick={() => setSelectedStudentId(p.id)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '10px 12px', borderRadius: '12px', background: '#ffffff',
                      border: '1px solid #f1f5f9', cursor: 'pointer', transition: 'all 0.15s ease',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#f1f5f9'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '24px', height: '24px', borderRadius: '50%',
                        background: rankBg, color: rankTextColor, fontSize: '11px', fontWeight: 800,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${rankColor}`
                      }}>
                        {idx + 1}
                      </div>

                      <div style={{
                        width: '32px', height: '32px', borderRadius: '50%',
                        background: '#e0e7ff', color: '#4338ca', fontSize: '13px', fontWeight: 700,
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        {p.avatar || p.name.charAt(0)}
                      </div>

                      <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                        {p.name}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#4f46e5' }}>
                        {p.wpm || 0} WPM
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#10b981' }}>
                        {p.accuracy || 0}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Activities */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Recent Activities
              </h3>
              <button type="button" onClick={() => navigate('/admin')} style={{ background: 'none', border: 'none', fontSize: '12px', fontWeight: 700, color: '#4f46e5', cursor: 'pointer' }}>
                View All
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {recentActivities.map((act) => (
                <div key={act.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '28px', height: '28px', borderRadius: '8px',
                      background: act.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '13px', flexShrink: 0
                    }}>
                      {act.icon}
                    </div>
                    <span style={{ fontSize: '12.5px', color: '#334155', fontWeight: 500 }}>
                      {act.text}
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600, flexShrink: 0 }}>
                    {act.time}
                  </span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* ══════════════ 4. BOTTOM SECTION: UPCOMING EVENTS TABLE ══════════════ */}
      <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '22px 24px', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            Upcoming Events
          </h3>
          <Link to="/events" style={{ fontSize: '12.5px', fontWeight: 700, color: '#4f46e5', textDecoration: 'none' }}>
            View All
          </Link>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Event Name</th>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Date & Time</th>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Participants</th>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Prize Pool</th>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {displayUpcomingEvents.map((ev, idx) => (
                <tr key={ev.id || idx} style={{ borderBottom: '1px solid #f8fafc', transition: 'background 0.15s' }}>
                  <td style={{ padding: '14px 16px', fontWeight: 700, color: '#0f172a' }}>
                    {ev.title}
                  </td>
                  <td style={{ padding: '14px 16px', color: '#475569' }}>
                    {ev.eventDate ? `${ev.eventDate}, ${ev.eventTime || '10:00 AM'}` : '23 Aug 2026, 02:00 PM'}
                  </td>
                  <td style={{ padding: '14px 16px', color: '#475569' }}>
                    {ev.currentParticipants || 64} / {ev.maxParticipants || 100} 👥
                  </td>
                  <td style={{ padding: '14px 16px', fontWeight: 700, color: '#0f172a' }}>
                    ₹{ev.prize ? ev.prize.toLocaleString('en-IN') : '5,000'}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{
                      background: '#eff6ff', color: '#2563eb', fontSize: '12px', fontWeight: 700,
                      padding: '4px 12px', borderRadius: '9999px', border: '1px solid #bfdbfe'
                    }}>
                      Upcoming
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══════════════ 5. COMPETITOR DETAIL PERFORMANCE MODAL ══════════════ */}
      {selectedStudent && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center',
          padding: '24px 16px', animation: 'fadeIn 0.2s ease-out',
        }} onClick={() => setSelectedStudentId(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '680px', width: '100%', maxHeight: '90vh', overflowY: 'auto',
            background: '#ffffff', borderRadius: '24px', border: '1px solid #e2e8f0',
            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)', padding: '28px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  {selectedStudent.name}
                </h2>
                <p style={{ fontSize: '13px', color: '#64748b', margin: '3px 0 0 0' }}>
                  ID: {selectedStudent.studentId || 'ZT-101'}
                </p>
              </div>
              <button
                onClick={() => setSelectedStudentId(null)}
                style={{
                  width: '36px', height: '36px', borderRadius: '50%', border: '1px solid #e2e8f0',
                  background: '#f8fafc', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <FiX size={18} />
              </button>
            </div>

            {/* 10 Stats Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px', marginBottom: '20px' }}>
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Current WPM</div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#4f46e5' }}>{selectedStudent.wpm || 0}</div>
              </div>
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Accuracy</div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#10b981' }}>{selectedStudent.accuracy || 0}%</div>
              </div>
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Total Score</div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>{selectedStudent.score || 0}</div>
              </div>
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Errors</div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#ef4444' }}>{selectedStudent.mistakes || 0}</div>
              </div>
            </div>

            {/* Progress */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                <span>Tournament Progress</span>
                <span>{selectedStudent.progress || 85}%</span>
              </div>
              <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden' }}>
                <div style={{ width: `${selectedStudent.progress || 85}%`, height: '100%', background: '#10b981', borderRadius: '9999px' }} />
              </div>
            </div>

            <button
              onClick={() => setSelectedStudentId(null)}
              style={{
                width: '100%', height: '44px', borderRadius: '12px',
                background: '#4f46e5', color: '#ffffff', fontWeight: 700, fontSize: '14px', border: 'none', cursor: 'pointer'
              }}
            >
              Close Performance Panel
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
