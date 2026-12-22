import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { collection, addDoc } from 'firebase/firestore';
import { createTypingState, processKeystroke, updateTimerState, formatTime } from '../lib/typingEngine';
import { blockCopyPaste } from '../lib/antiCheat';
import { getShuffledParagraph } from '../constants/theme';
import { 
  FiZap, FiTarget, FiClock, FiRefreshCw, FiHash, 
  FiAward, FiPlay, FiStar, FiFileText, FiEdit, FiSettings, FiChevronRight, 
  FiArrowLeft, FiBarChart2, FiX, FiVolume2, FiVolumeX, FiTrash2
} from 'react-icons/fi';
import Seo from '../components/Seo';

const SESSIONS_STORAGE_KEY = 'zt_practice_sessions_v2';
const SETTINGS_STORAGE_KEY = 'zt_practice_settings_v2';

const DURATION_OPTIONS = [
  { label: '30 Seconds', value: 30 },
  { label: '1 Minute', value: 60 },
  { label: '2 Minutes', value: 120 },
  { label: '5 Minutes', value: 300 },
  { label: '10 Minutes', value: 600 },
];

const DIFFICULTY_OPTIONS = [
  { label: 'Easy', value: 'easy' },
  { label: 'Medium', value: 'medium' },
  { label: 'Hard', value: 'hard' },
];

const TEXT_TYPES = [
  { id: 'paragraph', title: 'Paragraph', subtitle: 'Practice with paragraphs', icon: '📄', color: '#4f46e5', bg: '#eff6ff' },
  { id: 'quotes', title: 'Quotes', subtitle: 'Practice with quotes', icon: '❝', color: '#f59e0b', bg: '#fffbeb' },
  { id: 'random_words', title: 'Random Words', subtitle: 'Practice random words', icon: 'A', color: '#10b981', bg: '#ecfdf5' },
  { id: 'numbers', title: 'Numbers', subtitle: 'Practice with numbers', icon: '123', color: '#2563eb', bg: '#eff6ff' },
];

const FAMOUS_QUOTES = [
  "The only way to do great work is to love what you do. If you haven't found it yet, keep looking. Don't settle.",
  "Success is not final, failure is not fatal: it is the courage to continue that counts in every endeavor.",
  "Focus on accuracy first, and the speed will naturally follow with patience, daily discipline, and calm effort.",
  "You cannot change your future, but you can change your habits, and surely your habits will change your future.",
  "Believe you can and you're halfway there. Dedication and consistency turn aspirations into daily reality.",
  "It does not matter how slowly you go as long as you do not stop. Small daily improvements lead to massive results.",
  "The secret of getting ahead is getting started. The secret of getting started is breaking complex tasks into small steps."
];

const INITIAL_BASELINE_SESSIONS = [
  { id: 'init_1', type: 'paragraph', typeTitle: 'Paragraph', typeIcon: '📄', durationSeconds: 600, durationFormatted: '10 min', speed: 45, accuracy: 96, score: 432, mistakes: 2, totalTyped: 450, timestamp: new Date(Date.now() - 3600000).toISOString() },
  { id: 'init_2', type: 'quotes', typeTitle: 'Quotes', typeIcon: '❝', durationSeconds: 600, durationFormatted: '10 min', speed: 52, accuracy: 95, score: 494, mistakes: 3, totalTyped: 520, timestamp: new Date(Date.now() - 7200000).toISOString() },
  { id: 'init_3', type: 'numbers', typeTitle: 'Numbers', typeIcon: '123', durationSeconds: 300, durationFormatted: '5 min', speed: 38, accuracy: 94, score: 357, mistakes: 4, totalTyped: 190, timestamp: new Date(Date.now() - 14400000).toISOString() },
];

export default function Practice() {
  const { user } = useAuth();
  const typingRef = useRef(null);
  const audioCtxRef = useRef(null);
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedDuration, setSelectedDuration] = useState(600);
  const [selectedDifficulty, setSelectedDifficulty] = useState('medium');
  const [selectedTextType, setSelectedTextType] = useState('paragraph');
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : { sound: true, liveWpm: true, liveAccuracy: true };
    } catch { return { sound: true, liveWpm: true, liveAccuracy: true }; }
  });
  const [sessions, setSessions] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return INITIAL_BASELINE_SESSIONS;
    } catch { return INITIAL_BASELINE_SESSIONS; }
  });

  useEffect(() => { localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions)); }, [sessions]);
  useEffect(() => { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings)); }, [settings]);

  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customTextInput, setCustomTextInput] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [selectedSessionDetail, setSelectedSessionDetail] = useState(null);
  const [typingState, setTypingState] = useState(() => createTypingState('', 600));

  const playKeySound = useCallback(() => {
    if (!settings.sound) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(750, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.025);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.025);
    } catch (e) {}
  }, [settings.sound]);

  const generateText = useCallback((type, diff) => {
    if (type === 'numbers') {
      const nums = [];
      for (let i = 0; i < 80; i++) nums.push(Math.floor(Math.random() * 9000 + 1000));
      return nums.join(' ');
    } else if (type === 'random_words') {
      const words = ['keyboard', 'velocity', 'algorithm', 'system', 'practice', 'accuracy', 'championship', 'challenge', 'precision', 'developer', 'performance', 'journey', 'mountain', 'sunlight', 'progress', 'dynamic', 'focus', 'consistency', 'rhythm', 'mastery', 'stream', 'engine', 'speed', 'target'];
      const randomized = [];
      for (let i = 0; i < 90; i++) randomized.push(words[Math.floor(Math.random() * words.length)]);
      return randomized.join(' ');
    } else if (type === 'quotes') {
      const shuffled = [...FAMOUS_QUOTES].sort(() => Math.random() - 0.5);
      return shuffled.slice(0, 3).join(' ');
    } else return getShuffledParagraph({ difficulty: diff, length: 'any', category: 'all' });
  }, []);

  const startSession = (type = selectedTextType, duration = selectedDuration, diff = selectedDifficulty, customText = null) => {
    const p = customText || generateText(type, diff);
    setTypingState(createTypingState(p, duration));
    setActiveView('typing');
    setTimeout(() => typingRef.current?.focus(), 100);
  };

  useEffect(() => {
    const cleanup = typingRef.current ? blockCopyPaste(typingRef.current) : null;
    return () => cleanup?.();
  }, [activeView]);

  useEffect(() => {
    if (typingState.status !== 'active' || !typingState.startTime) return;
    const interval = setInterval(() => setTypingState(prev => updateTimerState(prev, Date.now())), 100);
    return () => clearInterval(interval);
  }, [typingState.status, typingState.startTime]);

  const recordedSessionRef = useRef(null);
  useEffect(() => {
    if (typingState.status === 'finished') {
      const sessionKey = `${typingState.startTime}_${typingState.wpm}_${typingState.accuracy}`;
      if (recordedSessionRef.current !== sessionKey && typingState.totalTyped > 0) {
        recordedSessionRef.current = sessionKey;
        const newSession = {
          id: 'sess_' + Date.now(),
          type: selectedTextType,
          typeTitle: TEXT_TYPES.find(t => t.id === selectedTextType)?.title || 'Paragraph',
          typeIcon: TEXT_TYPES.find(t => t.id === selectedTextType)?.icon || '📄',
          durationSeconds: typingState.duration,
          durationFormatted: `${Math.round(typingState.duration / 60) || 1} min`,
          speed: typingState.wpm,
          accuracy: typingState.accuracy,
          score: typingState.score,
          mistakes: typingState.mistakes,
          totalTyped: typingState.totalTyped,
          timestamp: new Date().toISOString(),
        };
        setSessions(prev => [newSession, ...prev]);
        if (user?.uid) {
          try { addDoc(collection(db, 'users', user.uid, 'practice_sessions'), { ...newSession, createdAt: new Date() }).catch(() => {}); } catch {}
        }
      }
    }
  }, [typingState, selectedTextType, user?.uid]);

  const handleKeyDown = useCallback((e) => {
    if (typingState.status !== 'active' && typingState.status !== 'ready') return;
    if (typingState.status === 'ready') {
      setTypingState(prev => ({ ...prev, status: 'active', startTime: Date.now(), timeLeft: prev.duration }));
    }
    if (e.key === 'Tab') { e.preventDefault(); return; }
    if (e.key === 'Backspace' || e.key.length === 1) {
      e.preventDefault();
      playKeySound();
      setTypingState(prev => processKeystroke(prev, e.key, Date.now()));
    }
  }, [typingState.status, playKeySound]);

  const { paragraph, status, duration, timeLeft, wpm, accuracy, score, mistakes, totalTyped, charStates, charIndex } = typingState;

  const calculatedMetrics = useMemo(() => {
    if (!sessions || sessions.length === 0) return { streak: 0, testsCompleted: 0, currentSpeed: 0, currentAccuracy: 100, bestSpeed: 0, totalPracticeFormatted: '0m', totalKeysFormatted: '0', avgAccuracy: 100 };
    const testsCompleted = sessions.length;
    const bestSpeed = Math.max(...sessions.map(s => s.speed || 0), 0);
    const latest = sessions[0];
    const totalSeconds = sessions.reduce((acc, s) => acc + (s.durationSeconds || 60), 0);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const totalKeys = sessions.reduce((acc, s) => acc + (s.totalTyped || 0), 0);
    const avgAcc = Math.round(sessions.reduce((acc, s) => acc + (s.accuracy || 0), 0) / sessions.length);
    const sessionDates = Array.from(new Set(sessions.map(s => new Date(s.timestamp || Date.now()).toISOString().split('T')[0]))).sort().reverse();
    let streak = 0;
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    if (sessionDates.includes(today) || sessionDates.includes(yesterday)) streak = sessionDates.length;
    else streak = Math.min(sessionDates.length, 1);
    return { streak, testsCompleted, currentSpeed: latest.speed, currentAccuracy: latest.accuracy, bestSpeed, totalPracticeFormatted: hours > 0 ? `${hours}h ${mins}m` : `${mins}m`, totalKeysFormatted: totalKeys.toLocaleString(), avgAccuracy: avgAcc };
  }, [sessions]);

  const heatmapGrid = useMemo(() => {
    const heatmapRows = ['10 min', '20 min', '30 min', '40 min', '50 min', '60+ min'];
    const heatmapDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    monday.setHours(0, 0, 0, 0);
    const dailyMinutes = [0, 0, 0, 0, 0, 0, 0];
    sessions.forEach(s => {
      const sessionDate = new Date(s.timestamp || Date.now());
      const diffDays = Math.floor((sessionDate - monday) / (1000 * 60 * 60 * 24));
      if (diffDays >= 0 && diffDays < 7) dailyMinutes[diffDays] += (s.durationSeconds || 60) / 60;
    });
    const grid = heatmapRows.map((_, rIdx) => {
      const thresholdMinutes = (rIdx + 1) * 10;
      return heatmapDays.map((_, dayIdx) => {
        const dayMins = dailyMinutes[dayIdx];
        if (dayMins === 0) return '#ffffff';
        if (dayMins >= thresholdMinutes + 10) return '#86efac';
        if (dayMins >= thresholdMinutes) return '#fef08a';
        return '#dcfce7';
      });
    });
    return { heatmapRows, heatmapDays, grid };
  }, [sessions]);

  const formatSessionTime = (isoString) => {
    if (!isoString) return 'Just now';
    const date = new Date(isoString);
    const timeStr = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    return date.toDateString() === new Date().toDateString() ? `Today, ${timeStr}` : `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${timeStr}`;
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh', padding: '24px 32px 60px 32px', color: '#0f172a', fontFamily: 'var(--font-primary)' }}>
      <Seo title="Practice Panel - Master Typing Speed & Accuracy" description="Real-time typing practice arena with live analytics, speed tracking, custom text imports, and streak history." />
      {activeView === 'dashboard' ? (
        <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '14px', background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.12) 0%, rgba(37, 99, 235, 0.12) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
                <FiTarget size={22} />
              </div>
              <div>
                <h1 style={{ fontSize: '22px', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>Practice Panel</h1>
                <p style={{ fontSize: '13px', color: '#64748b', margin: '2px 0 0 0', fontWeight: 500 }}>Practice daily and improve your typing speed and accuracy</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>🔥</span>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800, lineHeight: 1.1 }}>{calculatedMetrics.streak}</div>
                  <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: 600 }}>Day Streak</div>
                </div>
              </div>
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>🎯</span>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800, lineHeight: 1.1 }}>{calculatedMetrics.testsCompleted}</div>
                  <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: 600 }}>Tests Completed</div>
                </div>
              </div>
              <button type="button" onClick={() => setShowSettingsModal(true)} style={{ height: '42px', padding: '0 18px', borderRadius: '12px', background: '#4f46e5', color: '#ffffff', border: 'none', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <FiSettings size={15} /> Practice Settings
              </button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '14px' }}>
            {[
              { label: 'Current Speed', val: `${calculatedMetrics.currentSpeed} WPM`, icon: FiZap, color: '#4f46e5' },
              { label: 'Accuracy', val: `${calculatedMetrics.currentAccuracy}%`, icon: FiTarget, color: '#10b981' },
              { label: 'Best Speed', val: `${calculatedMetrics.bestSpeed} WPM`, icon: FiAward, color: '#f59e0b' },
              { label: 'Total Practice', val: calculatedMetrics.totalPracticeFormatted, icon: FiClock, color: '#2563eb' },
              { label: 'Keys Typed', val: calculatedMetrics.totalKeysFormatted, icon: FiHash, color: '#ec4899' },
              { label: 'Avg Accuracy', val: `${calculatedMetrics.avgAccuracy}%`, icon: FiStar, color: '#8b5cf6' }
            ].map((m, i) => (
              <div key={i} style={{ background: '#ffffff', borderRadius: '16px', padding: '16px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: `${m.color}14`, color: m.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <m.icon size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>{m.label}</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{m.val}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '20px' }}>
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 20px 0' }}>Quick Practice</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '22px' }}>
                {[[selectedDuration, setSelectedDuration, DURATION_OPTIONS, FiClock], [selectedDifficulty, setSelectedDifficulty, DIFFICULTY_OPTIONS, FiBarChart2], [selectedTextType, setSelectedTextType, TEXT_TYPES.map(t => ({ label: t.title, value: t.id })), FiFileText]].map(([v, s, opt, Icon], i) => (
                  <div key={i}>
                    <select value={v} onChange={e => s(e.target.value)} style={{ width: '100%', height: '42px', padding: '0 10px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13px', cursor: 'pointer' }}>
                      {opt.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <button onClick={() => startSession()} style={{ width: '100%', height: '48px', borderRadius: '12px', background: '#4f46e5', color: '#ffffff', fontWeight: 800, border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <FiPlay size={18} /> Start Practice
              </button>
            </div>
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 16px 0' }}>Practice Options</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', marginBottom: '12px' }}>
                {TEXT_TYPES.map(opt => (
                  <div key={opt.id} onClick={() => { setSelectedTextType(opt.id); startSession(opt.id); }} style={{ padding: '14px', borderRadius: '14px', cursor: 'pointer', border: selectedTextType === opt.id ? '2px solid #4f46e5' : '1px solid #e2e8f0', background: selectedTextType === opt.id ? '#eff6ff' : '#ffffff' }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 800 }}>{opt.title}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>{opt.subtitle}</div>
                  </div>
                ))}
              </div>
              <div onClick={() => setShowCustomModal(true)} style={{ padding: '14px 18px', borderRadius: '14px', cursor: 'pointer', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <FiEdit />
                  <div>
                    <div style={{ fontSize: '13.5px', fontWeight: 800 }}>Custom Text</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Practice with your own text</div>
                  </div>
                </div>
                <FiChevronRight />
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '20px' }}>
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0 }}>Recent Sessions</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>{sessions.length} recorded</span>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <tbody>
                  {sessions.slice(0, 6).map(s => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 0' }}>{s.typeTitle}</td>
                      <td style={{ padding: '10px 0' }}>{s.speed} WPM</td>
                      <td style={{ padding: '10px 0' }}>{s.accuracy}%</td>
                      <td style={{ padding: '10px 0' }}>{formatSessionTime(s.timestamp)}</td>
                      <td style={{ padding: '10px 0', textAlign: 'right' }}>
                        <button onClick={() => setSelectedSessionDetail(s)} style={{ background: '#eff6ff', border: 'none', color: '#2563eb', padding: '4px 8px', borderRadius: '6px', cursor: 'pointer' }}>
                          <FiBarChart2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 14px 0' }}>Typing Heatmap</h3>
              <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px', textAlign: 'center' }}>
                <thead><tr>{heatmapGrid.heatmapDays.map(d => <th key={d} style={{ fontSize: '11px', color: '#64748b' }}>{d}</th>)}</tr></thead>
                <tbody>
                  {heatmapGrid.grid.map((row, r) => (
                    <tr key={r}>
                      {row.map((color, c) => <td key={c}><div style={{ width: '100%', height: '18px', borderRadius: '4px', background: color, border: '1px solid #e2e8f0' }} /></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: '16px', padding: '10px', background: '#eff6ff', borderRadius: '12px', fontSize: '12px', color: '#1e40af', fontWeight: 600 }}>
                Practice daily to maintain your streak ({calculatedMetrics.streak} days)!
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ maxWidth: '960px', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
            <button onClick={() => setActiveView('dashboard')} style={{ background: '#ffffff', border: '1px solid #cbd5e1', padding: '8px 16px', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}><FiArrowLeft /> Back</button>
            <button onClick={() => startSession()} style={{ background: '#ffffff', border: '1px solid #cbd5e1', padding: '8px 16px', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}><FiRefreshCw /> Shuffle</button>
          </div>
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px', marginBottom: '20px', display: 'flex', justifyContent: 'space-around' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>TIME LEFT</div>
              <div style={{ fontSize: '36px', fontWeight: 900 }}>{status === 'active' ? formatTime(timeLeft) : formatTime(duration)}</div>
            </div>
            {settings.liveWpm && <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>WPM</div>
              <div style={{ fontSize: '36px', fontWeight: 900, color: '#4f46e5' }}>{wpm}</div>
            </div>}
            {settings.liveAccuracy && <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>ACCURACY</div>
              <div style={{ fontSize: '36px', fontWeight: 900, color: '#10b981' }}>{accuracy}%</div>
            </div>}
          </div>
          <div ref={typingRef} tabIndex={0} onKeyDown={handleKeyDown} style={{ background: '#ffffff', borderRadius: '20px', border: '1.5px solid #cbd5e1', padding: '28px', minHeight: '180px', fontSize: '19px', outline: 'none', position: 'relative' }}>
            {status === 'ready' && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.8)', zIndex: 5 }}>
                <button onClick={() => setTypingState(prev => ({ ...prev, status: 'active', startTime: Date.now() }))} style={{ padding: '14px 32px', borderRadius: '12px', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '16px', cursor: 'pointer' }}>Click to Start</button>
              </div>
            )}
            {paragraph.split('').map((char, index) => {
              const state = charStates[index];
              return (
                <span key={index} style={{ color: state === 'correct' ? '#10b981' : state === 'incorrect' ? '#ef4444' : '#0f172a', background: index === charIndex ? '#e0e7ff' : 'transparent', borderBottom: index === charIndex ? '2px solid #4f46e5' : 'none' }}>
                  {char}
                </span>
              );
            })}
          </div>
          {status === 'finished' && (
            <div style={{ background: '#ffffff', borderRadius: '20px', border: '2px solid #10b981', padding: '32px', textAlign: 'center', marginTop: '20px' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 800 }}>Session Complete!</h2>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '32px', margin: '20px 0' }}>
                <div><div>WPM</div><div style={{ fontSize: '32px', fontWeight: 900 }}>{wpm}</div></div>
                <div><div>ACCURACY</div><div style={{ fontSize: '32px', fontWeight: 900 }}>{accuracy}%</div></div>
                <div><div>SCORE</div><div style={{ fontSize: '32px', fontWeight: 900 }}>{score}</div></div>
              </div>
              <button onClick={() => setActiveView('dashboard')} style={{ padding: '12px 24px', borderRadius: '12px', border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer' }}>Return to Dashboard</button>
            </div>
          )}
        </div>
      )}
      {showSettingsModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }} onClick={() => setShowSettingsModal(false)}>
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: '500px', width: '100%', background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '28px', boxShadow: '0 25px 50px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#0f172a' }}>⚙️ Practice Settings</h3>
              <button onClick={() => setShowSettingsModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={20} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '13.5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {settings.sound ? <FiVolume2 style={{ color: '#4f46e5' }} /> : <FiVolumeX style={{ color: '#94a3b8' }} />}
                  <span>Mechanical Key Sound Feedback</span>
                </div>
                <input type="checkbox" checked={settings.sound} onChange={e => setSettings(prev => ({ ...prev, sound: e.target.checked }))} style={{ width: '18px', height: '18px', accentColor: '#4f46e5', cursor: 'pointer' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiZap style={{ color: '#f59e0b' }} />
                  <span>Real-time Live WPM Display</span>
                </div>
                <input type="checkbox" checked={settings.liveWpm} onChange={e => setSettings(prev => ({ ...prev, liveWpm: e.target.checked }))} style={{ width: '18px', height: '18px', accentColor: '#4f46e5', cursor: 'pointer' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiTarget style={{ color: '#10b981' }} />
                  <span>Real-time Accuracy %</span>
                </div>
                <input type="checkbox" checked={settings.liveAccuracy} onChange={e => setSettings(prev => ({ ...prev, liveAccuracy: e.target.checked }))} style={{ width: '18px', height: '18px', accentColor: '#4f46e5', cursor: 'pointer' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button type="button" onClick={() => setShowSettingsModal(false)} style={{ padding: '10px 24px', borderRadius: '10px', border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showCustomModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }} onClick={() => setShowCustomModal(false)}>
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', width: '100%', background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>✏️ Custom Text Practice</h3>
              <button onClick={() => setShowCustomModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={20} /></button>
            </div>
            <textarea rows={6} placeholder="Paste your custom text here..." value={customTextInput} onChange={e => setCustomTextInput(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '14px', outline: 'none', marginBottom: '16px' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setShowCustomModal(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Cancel</button>
              <button type="button" disabled={!customTextInput.trim()} onClick={() => { setShowCustomModal(false); startSession('custom', selectedDuration, selectedDifficulty, customTextInput.trim()); }} style={{ padding: '10px 22px', borderRadius: '10px', border: 'none', background: customTextInput.trim() ? '#4f46e5' : '#94a3b8', color: '#fff', fontWeight: 700, cursor: customTextInput.trim() ? 'pointer' : 'not-allowed' }}>Start Custom Session</button>
            </div>
          </div>
        </div>
      )}

      {selectedSessionDetail && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }} onClick={() => setSelectedSessionDetail(null)}>
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: '540px', width: '100%', background: '#ffffff', borderRadius: '24px', border: '1px solid #e2e8f0', padding: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>📊 Session Performance</h3>
                <div style={{ fontSize: '12px', color: '#64748b' }}>{formatSessionTime(selectedSessionDetail.timestamp)}</div>
              </div>
              <button onClick={() => setSelectedSessionDetail(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={20} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '14px', marginBottom: '20px' }}>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Type</div>
                <div style={{ fontSize: '16px', fontWeight: 800 }}>{selectedSessionDetail.typeTitle || 'Paragraph'}</div>
              </div>
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Duration</div>
                <div style={{ fontSize: '16px', fontWeight: 800 }}>{selectedSessionDetail.durationFormatted || '10 min'}</div>
              </div>
              <div style={{ padding: '14px', background: '#eff6ff', borderRadius: '12px', border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: 600 }}>Speed</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#2563eb' }}>{selectedSessionDetail.speed} WPM</div>
              </div>
              <div style={{ padding: '14px', background: '#ecfdf5', borderRadius: '12px', border: '1px solid #a7f3d0' }}>
                <div style={{ fontSize: '11px', color: '#065f46', fontWeight: 600 }}>Accuracy</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981' }}>{selectedSessionDetail.accuracy}%</div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button type="button" onClick={() => { setSessions(prev => prev.filter(s => s.id !== selectedSessionDetail.id)); setSelectedSessionDetail(null); }} style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #fecaca', background: '#fef2f2', color: '#ef4444', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FiTrash2 /> Delete Record
              </button>
              <button type="button" onClick={() => setSelectedSessionDetail(null)} style={{ padding: '10px 24px', borderRadius: '10px', border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
