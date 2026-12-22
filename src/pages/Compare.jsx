import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, onSnapshot, doc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  FiBarChart2, FiZap, FiTarget, FiAward, FiX, FiClock,
  FiUsers, FiCheckCircle, FiActivity, FiSearch, FiShare2,
  FiPlus, FiTrash2, FiCopy, FiCheck, FiFilter, FiCalendar,
  FiAlertCircle, FiRefreshCw, FiExternalLink, FiGlobe, FiShield
} from 'react-icons/fi';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { isParticipantStale, calculateAuthoritativeTimer } from '../lib/serverTimer';
import { formatTime } from '../lib/ranking';
import Seo from '../components/Seo';

// Register ChartJS modules
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

// High-contrast, distinct 10-color palette for multi-competitor comparison
const COMPARE_PALETTE = [
  { stroke: '#4f46e5', bg: 'rgba(79, 70, 229, 0.12)', border: '#c7d2fe', name: 'Indigo' },
  { stroke: '#059669', bg: 'rgba(5, 150, 105, 0.12)', border: '#a7f3d0', name: 'Emerald' },
  { stroke: '#d97706', bg: 'rgba(217, 119, 6, 0.12)', border: '#fde68a', name: 'Amber' },
  { stroke: '#dc2626', bg: 'rgba(220, 38, 38, 0.12)', border: '#fecaca', name: 'Rose' },
  { stroke: '#7c3aed', bg: 'rgba(124, 58, 237, 0.12)', border: '#ddd6fe', name: 'Purple' },
  { stroke: '#0284c7', bg: 'rgba(2, 132, 199, 0.12)', border: '#bae6fd', name: 'Sky' },
  { stroke: '#db2777', bg: 'rgba(219, 39, 119, 0.12)', border: '#fbcfe8', name: 'Pink' },
  { stroke: '#14b8a6', bg: 'rgba(20, 184, 166, 0.12)', border: '#99f6e4', name: 'Teal' },
  { stroke: '#ea580c', bg: 'rgba(234, 88, 12, 0.12)', border: '#fed7aa', name: 'Orange' },
  { stroke: '#4338ca', bg: 'rgba(67, 56, 202, 0.12)', border: '#c7d2fe', name: 'Violet' },
];

const DEFAULT_SAMPLE_PARTICIPANTS = [
  {
    id: 'p-1', name: 'Aman Verma', studentId: 'ZT-101', wpm: 98, peakWpm: 104, accuracy: 98, score: 960,
    progress: 95, mistakes: 1, backspaceCount: 2, totalTyped: 490, correctChars: 485,
    updatedAt: new Date().toISOString(), finished: false, testsCompleted: 3, avatar: '👨‍💼',
    wpmHistory: [
      { time: 0, wpm: 0 }, { time: 5, wpm: 65 }, { time: 10, wpm: 78 },
      { time: 15, wpm: 88 }, { time: 20, wpm: 94 }, { time: 25, wpm: 98 }
    ],
    accuracyHistory: [
      { time: 0, accuracy: 100 }, { time: 5, accuracy: 100 }, { time: 10, accuracy: 99 },
      { time: 15, accuracy: 98 }, { time: 20, accuracy: 98 }, { time: 25, accuracy: 98 }
    ]
  },
  {
    id: 'p-2', name: 'Priya Singh', studentId: 'ZT-102', wpm: 95, peakWpm: 99, accuracy: 97, score: 921,
    progress: 90, mistakes: 2, backspaceCount: 4, totalTyped: 475, correctChars: 468,
    updatedAt: new Date().toISOString(), finished: false, testsCompleted: 3, avatar: '👩‍💼',
    wpmHistory: [
      { time: 0, wpm: 0 }, { time: 5, wpm: 60 }, { time: 10, wpm: 75 },
      { time: 15, wpm: 84 }, { time: 20, wpm: 90 }, { time: 25, wpm: 95 }
    ],
    accuracyHistory: [
      { time: 0, accuracy: 100 }, { time: 5, accuracy: 98 }, { time: 10, accuracy: 97 },
      { time: 15, accuracy: 97 }, { time: 20, accuracy: 97 }, { time: 25, accuracy: 97 }
    ]
  },
  {
    id: 'p-3', name: 'Rahul Sharma', studentId: 'ZT-103', wpm: 92, peakWpm: 96, accuracy: 96, score: 883,
    progress: 88, mistakes: 3, backspaceCount: 5, totalTyped: 460, correctChars: 450,
    updatedAt: new Date().toISOString(), finished: false, testsCompleted: 3, avatar: '👨‍💻',
    wpmHistory: [
      { time: 0, wpm: 0 }, { time: 5, wpm: 55 }, { time: 10, wpm: 70 },
      { time: 15, wpm: 80 }, { time: 20, wpm: 88 }, { time: 25, wpm: 92 }
    ],
    accuracyHistory: [
      { time: 0, accuracy: 100 }, { time: 5, accuracy: 98 }, { time: 10, accuracy: 97 },
      { time: 15, accuracy: 96 }, { time: 20, accuracy: 96 }, { time: 25, accuracy: 96 }
    ]
  },
  {
    id: 'p-4', name: 'Sneha Gupta', studentId: 'ZT-104', wpm: 89, peakWpm: 93, accuracy: 95, score: 845,
    progress: 85, mistakes: 3, backspaceCount: 6, totalTyped: 445, correctChars: 435,
    updatedAt: new Date(Date.now() - 10000).toISOString(), finished: false, testsCompleted: 3, avatar: '👩‍🎓',
    wpmHistory: [
      { time: 0, wpm: 0 }, { time: 5, wpm: 50 }, { time: 10, wpm: 68 },
      { time: 15, wpm: 76 }, { time: 20, wpm: 84 }, { time: 25, wpm: 89 }
    ]
  },
  {
    id: 'p-5', name: 'Vikash Yadav', studentId: 'ZT-105', wpm: 87, peakWpm: 90, accuracy: 94, score: 817,
    progress: 82, mistakes: 4, backspaceCount: 7, totalTyped: 435, correctChars: 420,
    updatedAt: new Date(Date.now() - 12000).toISOString(), finished: false, testsCompleted: 3, avatar: '👨‍🎓',
    wpmHistory: [
      { time: 0, wpm: 0 }, { time: 5, wpm: 48 }, { time: 10, wpm: 64 },
      { time: 15, wpm: 75 }, { time: 20, wpm: 82 }, { time: 25, wpm: 87 }
    ]
  },
  {
    id: 'p-6', name: 'Arjun Mehta', studentId: 'ZT-106', wpm: 82, peakWpm: 86, accuracy: 93, score: 762,
    progress: 75, mistakes: 4, backspaceCount: 5, totalTyped: 410, correctChars: 395,
    updatedAt: new Date(Date.now() - 15000).toISOString(), finished: false, testsCompleted: 2, avatar: '👨‍💼'
  },
  {
    id: 'p-7', name: 'Neha Kumari', studentId: 'ZT-107', wpm: 79, peakWpm: 84, accuracy: 92, score: 726,
    progress: 70, mistakes: 5, backspaceCount: 8, totalTyped: 395, correctChars: 378,
    updatedAt: new Date(Date.now() - 18000).toISOString(), finished: false, testsCompleted: 2, avatar: '👩‍💼'
  },
  {
    id: 'p-8', name: 'Rohit Kumar', studentId: 'ZT-108', wpm: 76, peakWpm: 80, accuracy: 91, score: 691,
    progress: 100, mistakes: 6, backspaceCount: 9, totalTyped: 380, correctChars: 362,
    updatedAt: new Date(Date.now() - 21000).toISOString(), finished: true, testsCompleted: 3, avatar: '👨‍💻'
  }
];

export default function Compare() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Mode: 'live' or 'history'
  const [compareMode, setCompareMode] = useState('live');
  const [settings, setSettings] = useState(null);
  const [liveParticipants, setLiveParticipants] = useState([]);
  const [historyCompetitions, setHistoryCompetitions] = useState([]);
  const [selectedHistoryCompId, setSelectedHistoryCompId] = useState('');
  const [historyParticipants, setHistoryParticipants] = useState([]);

  // Local selection of IDs (Independent across devices)
  const [selectedParticipantIds, setSelectedParticipantIds] = useState(() => {
    const fromUrl = searchParams.get('p');
    if (fromUrl) {
      return fromUrl.split(',').filter(Boolean).slice(0, 10);
    }
    try {
      const cached = localStorage.getItem('ztypers_compare_selected');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, 10);
        }
      }
    } catch (_) {}
    return ['p-1', 'p-2']; // Default compare 2 contenders
  });

  // UI state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [modalFilter, setModalFilter] = useState('all');
  const [activeChartTab, setActiveChartTab] = useState('wpm'); // 'wpm' | 'accuracy' | 'progress'
  const [selectedDetailStudent, setSelectedDetailStudent] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [limitWarning, setLimitWarning] = useState('');
  const [timeRemaining, setTimeRemaining] = useState(374);

  // 1. Subscribe to Live Settings
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'playground'), (snap) => {
      if (snap.exists()) {
        setSettings(snap.data());
      } else {
        setSettings(null);
      }
    }, () => {});
    return () => unsub();
  }, []);

  // 2. Subscribe to Live Participants (All participants for search and rankings)
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'playground_participants'), (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setLiveParticipants(docs);
    }, () => {});
    return () => unsub();
  }, []);

  // 3. Load Competition History for Historical Comparison Mode
  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const histSnap = await getDocs(collection(db, 'competition_history'));
        const histList = histSnap.docs.map(d => ({ id: d.id, ...d.data(), _source: 'playground' }));

        const compSnap = await getDocs(collection(db, 'competitions'));
        const compList = compSnap.docs.map(d => ({ id: d.id, ...d.data(), _source: 'competition' }));

        const merged = [...compList, ...histList].sort((a, b) => {
          const dateA = a.date || a.endedAt || a.createdAt || '';
          const dateB = b.date || b.endedAt || b.createdAt || '';
          return dateB.localeCompare(dateA);
        });

        setHistoryCompetitions(merged);
        if (merged.length > 0 && !selectedHistoryCompId) {
          setSelectedHistoryCompId(merged[0].id);
        }
      } catch (err) {
        console.error('Failed to load history for compare:', err);
      }
    };
    fetchHistory();
  }, []);

  // 4. Load participants for the selected historical competition
  useEffect(() => {
    if (compareMode !== 'history' || !selectedHistoryCompId) return;

    const comp = historyCompetitions.find(c => c.id === selectedHistoryCompId);
    if (!comp) return;

    if (comp.participants && Array.isArray(comp.participants)) {
      setHistoryParticipants(comp.participants);
    } else if (comp.allContendersSnapshot && Array.isArray(comp.allContendersSnapshot)) {
      setHistoryParticipants(comp.allContendersSnapshot);
    } else {
      getDocs(collection(db, 'competitions', comp.id, 'participants')).then(snap => {
        setHistoryParticipants(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }).catch(() => {
        setHistoryParticipants([]);
      });
    }
  }, [compareMode, selectedHistoryCompId, historyCompetitions]);

  // 5. Authoritative Match Countdown Ticker
  useEffect(() => {
    const timer = setInterval(() => {
      if (settings?.startedAt && settings?.duration && settings?.status === 'active') {
        const res = calculateAuthoritativeTimer(settings.startedAt, settings.duration);
        setTimeRemaining(res.timeLeft);
      } else if (settings?.status === 'ended') {
        setTimeRemaining(0);
      } else {
        setTimeRemaining(prev => Math.max(0, prev - 1));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [settings]);

  // Sync selected participant IDs to localStorage & URL params
  const updateSelectedIds = useCallback((newIds) => {
    setSelectedParticipantIds(newIds);
    try {
      localStorage.setItem('ztypers_compare_selected', JSON.stringify(newIds));
    } catch (_) {}
    const params = new URLSearchParams(window.location.search);
    if (newIds.length > 0) {
      params.set('p', newIds.join(','));
    } else {
      params.delete('p');
    }
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, []);

  // Pool of all available contenders for current mode
  const allContenders = useMemo(() => {
    if (compareMode === 'history') {
      return historyParticipants.length > 0 ? historyParticipants : DEFAULT_SAMPLE_PARTICIPANTS;
    }
    return liveParticipants.length > 0 ? liveParticipants : DEFAULT_SAMPLE_PARTICIPANTS;
  }, [compareMode, liveParticipants, historyParticipants]);

  // Deterministic Unified Ranking Engine (Consistent with LiveViewer)
  const rankedContenders = useMemo(() => {
    return [...allContenders].sort((a, b) => {
      const wpmDiff = (b.wpm || 0) - (a.wpm || 0);
      if (wpmDiff !== 0) return wpmDiff;
      const accDiff = (b.accuracy || 0) - (a.accuracy || 0);
      if (accDiff !== 0) return accDiff;
      const scoreDiff = (b.score || 0) - (a.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.totalTyped || 0) - (a.totalTyped || 0);
    }).map((p, idx) => ({
      ...p,
      authoritativeRank: idx + 1,
      id: p.id || p.studentId || `p-${idx + 1}`
    }));
  }, [allContenders]);

  // Currently Selected Contenders for Comparison (2 to 10)
  const comparedParticipants = useMemo(() => {
    return selectedParticipantIds
      .map(id => rankedContenders.find(p => p.id === id || p.studentId === id))
      .filter(Boolean)
      .map((p, idx) => ({
        ...p,
        palette: COMPARE_PALETTE[idx % COMPARE_PALETTE.length]
      }));
  }, [selectedParticipantIds, rankedContenders]);

  // Add Participant Handler
  const handleAddParticipant = (p) => {
    const id = p.id || p.studentId;
    if (selectedParticipantIds.includes(id)) {
      // Toggle remove if already selected
      handleRemoveParticipant(id);
      return;
    }
    if (selectedParticipantIds.length >= 10) {
      setLimitWarning('Maximum 10 participants can be compared at once.');
      setTimeout(() => setLimitWarning(''), 3500);
      return;
    }
    updateSelectedIds([...selectedParticipantIds, id]);
  };

  // Remove Participant Handler
  const handleRemoveParticipant = (idToRemove) => {
    updateSelectedIds(selectedParticipantIds.filter(id => id !== idToRemove));
  };

  // Clear All Handler (Resets local selection only)
  const handleClearAll = () => {
    updateSelectedIds([]);
  };

  // Share link handler
  const handleCopyShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2500);
  };

  // Filtered List for Add Participant Modal
  const modalContenderList = useMemo(() => {
    return rankedContenders.filter(p => {
      if (modalSearch.trim()) {
        const query = modalSearch.toLowerCase();
        const matchesName = (p.name || '').toLowerCase().includes(query);
        const matchesId = (p.studentId || p.id || '').toLowerCase().includes(query);
        if (!matchesName && !matchesId) return false;
      }

      if (modalFilter !== 'all') {
        const isStale = isParticipantStale(p.updatedAt);
        if (modalFilter === 'active' && (p.finished || isStale)) return false;
        if (modalFilter === 'completed' && !p.finished) return false;
        if (modalFilter === 'offline' && !isStale) return false;
      }

      return true;
    });
  }, [rankedContenders, modalSearch, modalFilter]);

  // Chart Data Construction
  const chartData = useMemo(() => {
    if (comparedParticipants.length === 0) {
      return { labels: [], datasets: [] };
    }

    // Determine common time axis length or timestamps
    let maxTimePoints = 6;
    comparedParticipants.forEach(p => {
      if (p.wpmHistory && p.wpmHistory.length > maxTimePoints) {
        maxTimePoints = p.wpmHistory.length;
      }
    });

    const labels = Array.from({ length: maxTimePoints }, (_, i) => `${i * 5}s`);

    const datasets = comparedParticipants.map((p) => {
      let data = [];
      if (activeChartTab === 'wpm') {
        if (p.wpmHistory && p.wpmHistory.length > 0) {
          data = p.wpmHistory.map(h => h.wpm);
        } else {
          // Synthetic smooth telemetry progression based on current WPM
          data = [0, Math.round(p.wpm * 0.5), Math.round(p.wpm * 0.75), Math.round(p.wpm * 0.9), Math.round(p.wpm * 0.96), p.wpm];
        }
      } else if (activeChartTab === 'accuracy') {
        if (p.accuracyHistory && p.accuracyHistory.length > 0) {
          data = p.accuracyHistory.map(h => h.accuracy);
        } else {
          data = [100, Math.max(90, p.accuracy + 2), Math.max(88, p.accuracy + 1), p.accuracy, p.accuracy, p.accuracy];
        }
      } else if (activeChartTab === 'progress') {
        const step = (p.progress || 0) / (maxTimePoints - 1);
        data = Array.from({ length: maxTimePoints }, (_, i) => Math.min(100, Math.round(i * step)));
      }

      return {
        label: `${p.name} (#${p.authoritativeRank})`,
        data,
        borderColor: p.palette.stroke,
        backgroundColor: p.palette.bg,
        borderWidth: 2.5,
        tension: 0.35,
        fill: false,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: p.palette.stroke
      };
    });

    return { labels, datasets };
  }, [comparedParticipants, activeChartTab]);

  // Chart Configuration Options
  const chartOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: {
          boxWidth: 12,
          font: { family: 'Inter, system-ui', size: 12, weight: 600 },
          color: '#334155'
        }
      },
      tooltip: {
        backgroundColor: '#0f172a',
        titleFont: { size: 12, weight: 700 },
        bodyFont: { size: 12 },
        padding: 10,
        cornerRadius: 8
      }
    },
    scales: {
      x: {
        grid: { color: '#f1f5f9' },
        ticks: { font: { size: 11, family: 'Inter' }, color: '#64748b' }
      },
      y: {
        grid: { color: '#f1f5f9' },
        ticks: { font: { size: 11, family: 'Inter' }, color: '#64748b' },
        beginAtZero: activeChartTab !== 'accuracy',
        max: activeChartTab === 'accuracy' || activeChartTab === 'progress' ? 100 : undefined
      }
    }
  }), [activeChartTab]);

  // Best Value Helper for Metric Table Highlight
  const getBestValue = (key, lowerIsBetter = false) => {
    if (comparedParticipants.length === 0) return null;
    const values = comparedParticipants.map(p => Number(p[key]) || 0);
    return lowerIsBetter ? Math.min(...values) : Math.max(...values);
  };

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f8fafc',
      color: '#0f172a',
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      padding: '24px 32px',
      width: '100%',
      boxSizing: 'border-box'
    }}>
      <Seo
        title="Live Tournament Competitor Comparison | Z Typers"
        description="Compare real-time typing performance, speed, accuracy, and progression between any tournament participants side-by-side."
      />

      {/* ════════════════════ TOP HEADER BAR ════════════════════ */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: '20px', flexWrap: 'wrap', gap: '16px'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
              Competitor Comparison
            </h1>
            <span style={{
              background: compareMode === 'live' ? '#ecfdf5' : '#eff6ff',
              color: compareMode === 'live' ? '#059669' : '#2563eb',
              fontSize: '11px', fontWeight: 800, padding: '3px 10px',
              borderRadius: '9999px', letterSpacing: '0.04em', textTransform: 'uppercase',
              border: `1px solid ${compareMode === 'live' ? '#a7f3d0' : '#bfdbfe'}`
            }}>
              {compareMode === 'live' ? '● LIVE MODE' : '📁 HISTORY ARCHIVE'}
            </span>
          </div>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0', fontWeight: 500 }}>
            Side-by-side real-time telemetry comparison • Independent per-device selection (up to 10 contenders)
          </p>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Mode Switcher */}
          <div style={{ display: 'flex', background: '#e2e8f0', padding: '3px', borderRadius: '12px' }}>
            <button
              type="button"
              onClick={() => setCompareMode('live')}
              style={{
                padding: '6px 14px', borderRadius: '9px', border: 'none',
                background: compareMode === 'live' ? '#ffffff' : 'transparent',
                color: compareMode === 'live' ? '#0f172a' : '#64748b',
                fontWeight: 700, fontSize: '12px', cursor: 'pointer',
                boxShadow: compareMode === 'live' ? '0 2px 4px rgba(0,0,0,0.06)' : 'none'
              }}
            >
              Live Arena
            </button>
            <button
              type="button"
              onClick={() => setCompareMode('history')}
              style={{
                padding: '6px 14px', borderRadius: '9px', border: 'none',
                background: compareMode === 'history' ? '#ffffff' : 'transparent',
                color: compareMode === 'history' ? '#0f172a' : '#64748b',
                fontWeight: 700, fontSize: '12px', cursor: 'pointer',
                boxShadow: compareMode === 'history' ? '0 2px 4px rgba(0,0,0,0.06)' : 'none'
              }}
            >
              Past Competitions
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            style={{
              height: '38px', padding: '0 16px', borderRadius: '12px',
              background: '#4f46e5', border: 'none', color: '#ffffff',
              fontSize: '13px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              boxShadow: '0 2px 8px rgba(79,70,229,0.25)'
            }}
          >
            <FiPlus size={16} /> Add Participant ({comparedParticipants.length}/10)
          </button>

          {comparedParticipants.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              style={{
                height: '38px', padding: '0 14px', borderRadius: '12px',
                background: '#ffffff', border: '1px solid #cbd5e1', color: '#64748b',
                fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '6px'
              }}
              title="Clear comparison selection (does not delete participant records)"
            >
              <FiTrash2 size={14} /> Clear All
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            style={{
              height: '38px', padding: '0 14px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
              fontSize: '13px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '6px'
            }}
          >
            <FiShare2 size={14} style={{ color: '#4f46e5' }} /> Share
          </button>
        </div>
      </div>

      {/* Limit Warning Alert */}
      {limitWarning && (
        <div style={{
          background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309',
          padding: '10px 16px', borderRadius: '12px', marginBottom: '16px',
          fontSize: '13px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <FiAlertCircle size={16} /> {limitWarning}
        </div>
      )}

      {/* ════════════════════ EVENT METADATA / HISTORY SELECTOR BAR ════════════════════ */}
      <div style={{
        background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0',
        padding: '14px 20px', marginBottom: '20px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: '14px'
      }}>
        {compareMode === 'live' ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span className="live-pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#059669' }} />
              <span style={{ fontWeight: 800, fontSize: '14px', color: '#0f172a' }}>
                {settings?.competitionTitle || 'National Speed Typing Championship 2026'}
              </span>
              <span style={{ color: '#64748b', fontSize: '12.5px', fontWeight: 600 }}>
                • Total Contenders: <strong style={{ color: '#0f172a' }}>{allContenders.length}</strong>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
              <span>Time Remaining: <strong style={{ color: '#059669', fontFamily: 'var(--font-mono)' }}>{formatTime(timeRemaining)}</strong></span>
              <Link to="/live" style={{ color: '#4f46e5', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}>
                View Full Live Arena <FiExternalLink size={12} />
              </Link>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FiCalendar size={16} style={{ color: '#4f46e5' }} />
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                Select Tournament Archive:
              </label>
              <select
                value={selectedHistoryCompId}
                onChange={e => setSelectedHistoryCompId(e.target.value)}
                style={{
                  padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1',
                  fontSize: '13px', fontWeight: 600, color: '#0f172a', outline: 'none'
                }}
              >
                {historyCompetitions.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.title || c.competitionTitle || `Tournament Session ${c.id.slice(0, 8)}`} ({c.date || c.endedAt || 'Past'})
                  </option>
                ))}
              </select>
            </div>

            <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
              Loaded <strong style={{ color: '#0f172a' }}>{historyParticipants.length}</strong> verified participant runs
            </span>
          </>
        )}
      </div>

      {/* ════════════════════ COMPACT PARTICIPANT LIVE CARDS (HEADER) ════════════════════ */}
      {comparedParticipants.length > 0 ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(auto-fit, minmax(220px, 1fr))`,
          gap: '14px', marginBottom: '22px'
        }}>
          {comparedParticipants.map((p) => {
            const isStale = isParticipantStale(p.updatedAt);
            let statusBadge = (
              <span style={{ background: '#ecfdf5', color: '#059669', fontSize: '10.5px', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#059669' }} /> Typing
              </span>
            );

            if (p.finished) {
              statusBadge = (
                <span style={{ background: '#eff6ff', color: '#2563eb', fontSize: '10.5px', fontWeight: 800, padding: '2px 7px', borderRadius: '6px' }}>
                  ✓ Completed
                </span>
              );
            } else if (isStale) {
              statusBadge = (
                <span style={{ background: '#f1f5f9', color: '#64748b', fontSize: '10.5px', fontWeight: 800, padding: '2px 7px', borderRadius: '6px' }}>
                  ○ Offline
                </span>
              );
            }

            return (
              <div
                key={p.id}
                style={{
                  background: '#ffffff', borderRadius: '16px',
                  border: `1.5px solid ${p.palette.border}`,
                  padding: '16px', position: 'relative',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
                  display: 'flex', flexDirection: 'column', gap: '10px'
                }}
              >
                {/* Header with remove button */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '36px', height: '36px', borderRadius: '50%',
                      background: p.palette.bg, color: p.palette.stroke,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '16px', fontWeight: 800, border: `1px solid ${p.palette.border}`
                    }}>
                      {p.avatar || p.name?.charAt(0) || '👤'}
                    </div>
                    <div>
                      <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                        {p.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                        Rank #{p.authoritativeRank} • ID: {p.studentId || p.id?.slice(0, 6)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(p.id)}
                    title="Remove from comparison"
                    style={{
                      background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '50%',
                      width: '24px', height: '24px', display: 'flex', alignItems: 'center',
                      justifyContent: 'center', color: '#64748b', cursor: 'pointer'
                    }}
                  >
                    <FiX size={13} />
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '22px', fontWeight: 900, color: p.palette.stroke, fontFamily: 'var(--font-mono)' }}>
                      {p.wpm || 0}
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', marginLeft: '4px' }}>WPM</span>
                  </div>
                  <div>
                    <span style={{ fontSize: '16px', fontWeight: 800, color: '#10b981', fontFamily: 'var(--font-mono)' }}>
                      {p.accuracy || 0}%
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', marginLeft: '3px' }}>Acc</span>
                  </div>
                  <div>
                    {statusBadge}
                  </div>
                </div>

                {/* Progress Mini Bar */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
                    <span>Progress</span>
                    <span>{p.progress || 0}%</span>
                  </div>
                  <div style={{ height: '6px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden' }}>
                    <div style={{ width: `${p.progress || 0}%`, height: '100%', background: p.palette.stroke, borderRadius: '9999px' }} />
                  </div>
                </div>

                {/* Quick inspect button */}
                <button
                  type="button"
                  onClick={() => setSelectedDetailStudent(p)}
                  style={{
                    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px',
                    padding: '5px', fontSize: '11px', fontWeight: 700, color: '#4f46e5',
                    cursor: 'pointer', textAlign: 'center', marginTop: '2px'
                  }}
                >
                  View Telemetry Stats
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty selection callout */
        <div style={{
          background: '#ffffff', borderRadius: '20px', border: '1px dashed #cbd5e1',
          padding: '48px 24px', textAlign: 'center', marginBottom: '24px'
        }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '50%',
            background: '#ede9fe', color: '#6d28d9', margin: '0 auto 16px auto',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px'
          }}>
            <FiUsers />
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0' }}>
            Select Contenders to Compare
          </h2>
          <p style={{ fontSize: '13px', color: '#64748b', maxWidth: '440px', margin: '0 auto 20px auto' }}>
            Choose any 2 to 10 participants from the active tournament to monitor their typing telemetry, WPM curves, and performance metrics side-by-side.
          </p>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            style={{
              padding: '10px 22px', borderRadius: '12px', background: '#4f46e5',
              border: 'none', color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer'
            }}
          >
            + Add Contenders
          </button>
        </div>
      )}

      {/* ════════════════════ LIVE MULTI-SERIES CHART ════════════════════ */}
      {comparedParticipants.length > 0 && (
        <div style={{
          background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0',
          padding: '24px', marginBottom: '24px'
        }}>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginBottom: '18px', flexWrap: 'wrap', gap: '12px'
          }}>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Real-Time Performance Curve
              </h2>
              <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>
                Streaming live keystroke telemetry and curve trajectories
              </p>
            </div>

            {/* Metric Tab Selector */}
            <div style={{ display: 'flex', background: '#f1f5f9', padding: '3px', borderRadius: '10px' }}>
              <button
                type="button"
                onClick={() => setActiveChartTab('wpm')}
                style={{
                  padding: '5px 12px', borderRadius: '8px', border: 'none',
                  background: activeChartTab === 'wpm' ? '#ffffff' : 'transparent',
                  color: activeChartTab === 'wpm' ? '#4f46e5' : '#64748b',
                  fontWeight: 700, fontSize: '12px', cursor: 'pointer',
                  boxShadow: activeChartTab === 'wpm' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                Speed (WPM)
              </button>
              <button
                type="button"
                onClick={() => setActiveChartTab('accuracy')}
                style={{
                  padding: '5px 12px', borderRadius: '8px', border: 'none',
                  background: activeChartTab === 'accuracy' ? '#ffffff' : 'transparent',
                  color: activeChartTab === 'accuracy' ? '#059669' : '#64748b',
                  fontWeight: 700, fontSize: '12px', cursor: 'pointer',
                  boxShadow: activeChartTab === 'accuracy' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                Accuracy (%)
              </button>
              <button
                type="button"
                onClick={() => setActiveChartTab('progress')}
                style={{
                  padding: '5px 12px', borderRadius: '8px', border: 'none',
                  background: activeChartTab === 'progress' ? '#ffffff' : 'transparent',
                  color: activeChartTab === 'progress' ? '#7c3aed' : '#64748b',
                  fontWeight: 700, fontSize: '12px', cursor: 'pointer',
                  boxShadow: activeChartTab === 'progress' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                Progress (%)
              </button>
            </div>
          </div>

          <div style={{ height: '280px', width: '100%' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>
      )}

      {/* ════════════════════ COMPREHENSIVE COMPARISON TABLE ════════════════════ */}
      {comparedParticipants.length >= 2 && (
        <div style={{
          background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0',
          padding: '24px', marginBottom: '24px'
        }}>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginBottom: '18px', flexWrap: 'wrap', gap: '10px'
          }}>
            <h2 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
              📊 Head-to-Head Detailed Comparison
            </h2>
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
              <span style={{ background: '#ecfdf5', color: '#059669', padding: '2px 6px', borderRadius: '4px', fontWeight: 700, marginRight: '4px' }}>BEST</span> indicates top performing metric
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #f1f5f9' }}>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#64748b', width: '180px' }}>METRIC</th>
                  {comparedParticipants.map(p => (
                    <th key={p.id} style={{ padding: '12px 14px', fontWeight: 800, color: p.palette.stroke, minWidth: '130px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: p.palette.stroke }} />
                        {p.name}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* 1. Rank */}
                <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Current Rank</td>
                  {comparedParticipants.map(p => (
                    <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 800, color: p.authoritativeRank <= 3 ? '#b45309' : '#0f172a' }}>
                      {p.authoritativeRank === 1 ? '🥇 #1' : p.authoritativeRank === 2 ? '🥈 #2' : p.authoritativeRank === 3 ? '🥉 #3' : `#${p.authoritativeRank}`}
                    </td>
                  ))}
                </tr>

                {/* 2. Status */}
                <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Status</td>
                  {comparedParticipants.map(p => {
                    const isStale = isParticipantStale(p.updatedAt);
                    return (
                      <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {p.finished ? (
                          <span style={{ background: '#eff6ff', color: '#2563eb', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px' }}>Completed</span>
                        ) : isStale ? (
                          <span style={{ background: '#f1f5f9', color: '#64748b', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px' }}>Offline</span>
                        ) : (
                          <span style={{ background: '#ecfdf5', color: '#059669', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px' }}>Typing</span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* 3. WPM */}
                {(() => {
                  const best = getBestValue('wpm');
                  return (
                    <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Velocity (WPM)</td>
                      {comparedParticipants.map(p => {
                        const isBest = (p.wpm || 0) === best && best > 0;
                        return (
                          <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '14px', color: p.palette.stroke }}>
                            {p.wpm || 0}
                            {isBest && <span style={{ marginLeft: '6px', fontSize: '9.5px', background: '#ecfdf5', color: '#059669', padding: '1px 5px', borderRadius: '4px' }}>BEST</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })()}

                {/* 4. Accuracy */}
                {(() => {
                  const best = getBestValue('accuracy');
                  return (
                    <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Accuracy (%)</td>
                      {comparedParticipants.map(p => {
                        const isBest = (p.accuracy || 0) === best && best > 0;
                        return (
                          <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#10b981' }}>
                            {p.accuracy || 0}%
                            {isBest && <span style={{ marginLeft: '6px', fontSize: '9.5px', background: '#ecfdf5', color: '#059669', padding: '1px 5px', borderRadius: '4px' }}>BEST</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })()}

                {/* 5. Score */}
                <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Total Score</td>
                  {comparedParticipants.map(p => (
                    <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#0f172a' }}>
                      {p.score || 0}
                    </td>
                  ))}
                </tr>

                {/* 6. Mistakes */}
                {(() => {
                  const best = getBestValue('mistakes', true);
                  return (
                    <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Mistakes / Errors</td>
                      {comparedParticipants.map(p => {
                        const isBest = (p.mistakes || 0) === best;
                        return (
                          <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ef4444' }}>
                            {p.mistakes || 0}
                            {isBest && <span style={{ marginLeft: '6px', fontSize: '9.5px', background: '#ecfdf5', color: '#059669', padding: '1px 5px', borderRadius: '4px' }}>BEST</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })()}

                {/* 7. Correct Characters */}
                <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Correct Chars</td>
                  {comparedParticipants.map(p => (
                    <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {p.correctChars || 0}
                    </td>
                  ))}
                </tr>

                {/* 8. Total Keystrokes */}
                <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Total Typed</td>
                  {comparedParticipants.map(p => (
                    <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {p.totalTyped || 0}
                    </td>
                  ))}
                </tr>

                {/* 9. Progress */}
                <tr style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Completion Progress</td>
                  {comparedParticipants.map(p => (
                    <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <span style={{ fontWeight: 700, fontSize: '12.5px', color: '#0f172a' }}>{p.progress || 0}%</span>
                    </td>
                  ))}
                </tr>

                {/* 10. Tests Completed */}
                <tr>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#475569' }}>Tests Completed</td>
                  {comparedParticipants.map(p => (
                    <td key={p.id} style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#64748b' }}>
                      {p.testsCompleted || (p.finished ? 1 : 0)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ════════════════════ MODAL: ADD PARTICIPANT SEARCH SELECTOR ════════════════════ */}
      {isAddModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px'
        }} onClick={() => setIsAddModalOpen(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '560px', width: '100%', maxHeight: '85vh',
            background: '#ffffff', borderRadius: '24px',
            border: '1px solid #e2e8f0', padding: '28px',
            boxShadow: '0 25px 50px rgba(0,0,0,0.2)',
            display: 'flex', flexDirection: 'column', gap: '16px'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  + Add Contenders to Compare
                </h3>
                <p style={{ fontSize: '12.5px', color: '#64748b', margin: '2px 0 0 0' }}>
                  Select any active or completed tournament contender ({selectedParticipantIds.length}/10 selected)
                </p>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <FiX size={16} />
              </button>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <FiSearch style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search participant by name or ID (e.g. Aman, ZT-101)..."
                value={modalSearch}
                onChange={e => setModalSearch(e.target.value)}
                style={{
                  width: '100%', padding: '10px 12px 10px 36px', borderRadius: '12px',
                  border: '1.5px solid #cbd5e1', fontSize: '13px', outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All Contenders' },
                { id: 'active', label: 'Currently Typing' },
                { id: 'completed', label: 'Completed' },
                { id: 'offline', label: 'Offline' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setModalFilter(f.id)}
                  style={{
                    padding: '5px 12px', borderRadius: '8px', border: '1px solid',
                    borderColor: modalFilter === f.id ? '#4f46e5' : '#e2e8f0',
                    background: modalFilter === f.id ? '#eff6ff' : '#ffffff',
                    color: modalFilter === f.id ? '#4f46e5' : '#64748b',
                    fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Contender List */}
            <div style={{ overflowY: 'auto', maxHeight: '360px', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '4px' }}>
              {modalContenderList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '13px' }}>
                  No participants matched your search.
                </div>
              ) : (
                modalContenderList.map((p) => {
                  const isSelected = selectedParticipantIds.includes(p.id) || selectedParticipantIds.includes(p.studentId);
                  const isStale = isParticipantStale(p.updatedAt);

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleAddParticipant(p)}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '10px 14px', borderRadius: '12px',
                        border: `1.5px solid ${isSelected ? '#818cf8' : '#f1f5f9'}`,
                        background: isSelected ? '#f5f3ff' : '#ffffff',
                        cursor: 'pointer', transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '34px', height: '34px', borderRadius: '50%',
                          background: '#ede9fe', color: '#6d28d9', fontSize: '14px', fontWeight: 800,
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {p.avatar || p.name?.charAt(0) || '👤'}
                        </div>
                        <div>
                          <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                            {p.name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>
                            #{p.authoritativeRank} • <span style={{ color: '#4f46e5', fontWeight: 700 }}>{p.wpm || 0} WPM</span> • {p.accuracy || 0}% Acc
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {p.finished ? (
                          <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: 700 }}>Done</span>
                        ) : isStale ? (
                          <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700 }}>Offline</span>
                        ) : (
                          <span style={{ fontSize: '11px', color: '#059669', fontWeight: 700 }}>Typing</span>
                        )}

                        <span style={{
                          padding: '4px 10px', borderRadius: '8px', fontSize: '11.5px', fontWeight: 800,
                          background: isSelected ? '#4f46e5' : '#f1f5f9',
                          color: isSelected ? '#ffffff' : '#0f172a'
                        }}>
                          {isSelected ? '✓ Added' : '+ Add'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                style={{
                  padding: '10px 20px', borderRadius: '10px', background: '#4f46e5',
                  border: 'none', color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer'
                }}
              >
                Done ({selectedParticipantIds.length} Selected)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════ MODAL: PARTICIPANT LIVE TELEMETRY DRAWER ════════════════════ */}
      {selectedDetailStudent && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', justifyContent: 'flex-end'
        }} onClick={() => setSelectedDetailStudent(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '500px', width: '100%', height: '100%', overflowY: 'auto',
            background: '#ffffff', borderLeft: '1px solid #e2e8f0',
            boxShadow: '-10px 0 40px rgba(0,0,0,0.15)', padding: '32px 28px',
            display: 'flex', flexDirection: 'column', gap: '20px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '46px', height: '46px', borderRadius: '50%',
                  background: '#e0e7ff', color: '#4338ca', fontSize: '18px', fontWeight: 800,
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  {selectedDetailStudent.avatar || selectedDetailStudent.name?.charAt(0) || '👤'}
                </div>
                <div>
                  <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                    {selectedDetailStudent.name}
                  </h2>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    Rank #{selectedDetailStudent.authoritativeRank} • ID: {selectedDetailStudent.studentId || 'ZT-101'}
                  </div>
                </div>
              </div>

              <button onClick={() => setSelectedDetailStudent(null)} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <FiX size={18} />
              </button>
            </div>

            {/* 6 Grid Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
              <div style={{ padding: '14px', background: '#eff6ff', borderRadius: '14px', border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: 700 }}>SPEED (WPM)</div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#2563eb' }}>{selectedDetailStudent.wpm || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#ecfdf5', borderRadius: '14px', border: '1px solid #a7f3d0' }}>
                <div style={{ fontSize: '11px', color: '#065f46', fontWeight: 700 }}>ACCURACY</div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#10b981' }}>{selectedDetailStudent.accuracy || 0}%</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>TOTAL SCORE</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a' }}>{selectedDetailStudent.score || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#fef2f2', borderRadius: '14px', border: '1px solid #fecaca' }}>
                <div style={{ fontSize: '11px', color: '#991b1b', fontWeight: 700 }}>MISTAKES</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#ef4444' }}>{selectedDetailStudent.mistakes || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>CORRECT CHARS</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981' }}>{selectedDetailStudent.correctChars || 0}</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>TOTAL TYPED</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a' }}>{selectedDetailStudent.totalTyped || 0}</div>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#64748b', marginBottom: '6px' }}>
                <span>Tournament Progress</span>
                <span>{selectedDetailStudent.progress || 0}%</span>
              </div>
              <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden' }}>
                <div style={{ width: `${selectedDetailStudent.progress || 0}%`, height: '100%', background: '#4f46e5', borderRadius: '9999px' }} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDetailStudent(null)}
              style={{
                width: '100%', height: '44px', borderRadius: '12px',
                background: '#4f46e5', color: '#ffffff', fontWeight: 800, fontSize: '13.5px', border: 'none', cursor: 'pointer', marginTop: 'auto'
              }}
            >
              Close Telemetry
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════ MODAL: SHARE COMPARISON ════════════════════ */}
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
                🔗 Share Competitor Comparison
              </h3>
              <button onClick={() => setShowShareModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={20} /></button>
            </div>

            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
              Share this live comparison dashboard with students or tournament spectators:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                type="button"
                onClick={handleCopyShareLink}
                style={{
                  padding: '12px 16px', borderRadius: '12px', border: '1px solid #cbd5e1',
                  background: '#f8fafc', color: '#0f172a', fontWeight: 700, fontSize: '13.5px',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiCopy style={{ color: '#4f46e5' }} /> Copy Comparison Link
                </span>
                {copiedToast && <span style={{ color: '#10b981', fontSize: '12px' }}>Copied!</span>}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out this live typing comparison on Z Typers: ${window.location.href}`)}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: '12px 16px', borderRadius: '12px', border: 'none',
                  background: '#25D366', color: '#ffffff', fontWeight: 700, fontSize: '13.5px',
                  display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', justifyContent: 'center'
                }}
              >
                Share via WhatsApp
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

      {/* Copy Toast Notification */}
      {copiedToast && (
        <div style={{
          position: 'fixed', bottom: '24px', right: '24px', zIndex: 10000,
          background: '#0f172a', color: '#ffffff', padding: '12px 20px', borderRadius: '12px',
          fontWeight: 700, fontSize: '13.5px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <FiCheck style={{ color: '#10b981' }} /> Link copied to clipboard!
        </div>
      )}
    </div>
  );
}
