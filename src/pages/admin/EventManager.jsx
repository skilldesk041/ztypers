import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, where, onSnapshot, doc, setDoc, deleteDoc, addDoc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { EVENT_STATES, canTransitionEvent } from '../../lib/eventLifecycle';
import { checkAndSeedFirestore } from '../../lib/firestoreSeeder';
import {
  FiPlus, FiEdit2, FiTrash2, FiCalendar, FiDollarSign, FiUsers, FiClock,
  FiX, FiBarChart2, FiPlay, FiCheckCircle, FiCopy, FiAlertTriangle,
  FiCheck, FiCreditCard, FiImage, FiSearch, FiFilter, FiAward,
  FiInfo, FiType, FiActivity, FiChevronDown, FiBell, FiMoreVertical,
  FiRadio, FiFileText, FiDownload, FiSettings, FiVolume2, FiHelpCircle, FiRefreshCw
} from 'react-icons/fi';
import { Chart as ChartJS, ArcElement, Tooltip as ChartTooltip, Legend as ChartLegend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import Seo from '../../components/Seo';

ChartJS.register(ArcElement, ChartTooltip, ChartLegend);

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

function EventModal({ event, onSave, onClose, saving }) {
  const [title, setTitle] = useState(event?.title || '');
  const [description, setDescription] = useState(event?.description || '');
  const [eventDate, setEventDate] = useState(event?.eventDate || '');
  const [eventTime, setEventTime] = useState(event?.eventTime || '10:00 AM');
  const [registrationDeadline, setRegistrationDeadline] = useState(event?.registrationDeadline || '');
  const [duration, setDuration] = useState(event ? (event.duration ? event.duration / 60 : 10) : 10);
  const [prize, setPrize] = useState(event?.prize !== undefined ? event.prize : '');
  const [difficulty, setDifficulty] = useState(event?.difficulty || 'Medium');
  const [maxParticipants, setMaxParticipants] = useState(event?.maxParticipants || 100);
  const [entryFee, setEntryFee] = useState(event?.entryFee !== undefined ? event.entryFee : '');
  const [published, setPublished] = useState(event?.published || false);
  const [eventStatus, setEventStatus] = useState(event?.status || EVENT_STATES.REGISTRATION_OPEN);

  // Manual UPI details
  const [upiId, setUpiId] = useState(event?.upiId || '');
  const [qrCodeUrl, setQrCodeUrl] = useState(event?.qrCodeUrl || '');
  const [payeeName, setPayeeName] = useState(event?.payeeName || 'Z Typers Academy');
  const [whatsappPhone, setWhatsappPhone] = useState(event?.whatsappPhone || '');
  const [paymentNotes, setPaymentNotes] = useState(event?.paymentNotes || '');

  const [errors, setErrors] = useState({});

  const validate = () => {
    const errs = {};
    if (!title.trim()) errs.title = 'Event title is required';
    if (!eventDate) errs.eventDate = 'Event date is required';
    if (Number(duration) <= 0) errs.duration = 'Duration must be greater than 0';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!validate()) return;
    onSave({
      title: title.trim(),
      description: description.trim(),
      eventDate,
      eventTime,
      registrationDeadline: registrationDeadline || '',
      duration: (Number(duration) || 10) * 60,
      prize: prize !== '' ? Number(prize) : 0,
      difficulty,
      maxParticipants: maxParticipants ? Number(maxParticipants) : 100,
      entryFee: entryFee !== '' ? Number(entryFee) : 0,
      published,
      status: eventStatus,
      upiId: upiId.trim(),
      qrCodeUrl,
      payeeName: payeeName.trim(),
      whatsappPhone: whatsappPhone.trim(),
      paymentNotes: paymentNotes.trim(),
    }, event?.id);
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
      display: 'flex', justifyContent: 'center', alignItems: 'center',
      padding: '24px 16px',
    }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        width: '100%', maxWidth: '920px', maxHeight: '90vh',
        background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '24px',
        boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 28px', borderBottom: '1px solid #f1f5f9',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '42px', height: '42px', borderRadius: '12px',
              background: '#ede9fe', color: '#6d28d9',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <FiAward size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                {event ? 'Edit Tournament Event' : 'Create New Tournament Event'}
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748b', margin: '2px 0 0 0' }}>
                Set up tournament rules, entry fee, schedule, and prize distribution
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <FiX size={16} />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} style={{
          padding: '24px 28px', overflowY: 'auto', flex: 1,
          display: 'flex', flexDirection: 'column', gap: '18px',
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Event Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Inter-College Typing Cup 2026"
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: `1.5px solid ${errors.title ? '#ef4444' : '#cbd5e1'}`, fontSize: '14px', outline: 'none' }}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={e => setDifficulty(e.target.value)}
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '14px', outline: 'none' }}
              >
                {DIFFICULTIES.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
              Description
            </label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Brief overview of the competition rules and rewards..."
              rows={2}
              style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Event Date *
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={e => setEventDate(e.target.value)}
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Event Time
              </label>
              <input
                type="text"
                value={eventTime}
                onChange={e => setEventTime(e.target.value)}
                placeholder="10:00 AM"
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Duration (Min) *
              </label>
              <input
                type="number"
                value={duration}
                onChange={e => setDuration(e.target.value)}
                min={1}
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Prize Pool (₹)
              </label>
              <input
                type="number"
                value={prize}
                onChange={e => setPrize(e.target.value)}
                placeholder="0"
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Entry Fee (₹)
              </label>
              <input
                type="number"
                value={entryFee}
                onChange={e => setEntryFee(e.target.value)}
                placeholder="0"
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                Max Participants
              </label>
              <input
                type="number"
                value={maxParticipants}
                onChange={e => setMaxParticipants(e.target.value)}
                placeholder="100"
                style={{ width: '100%', height: '42px', padding: '0 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13.5px', outline: 'none' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px', borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{ padding: '10px 22px', borderRadius: '10px', border: 'none', background: '#2563eb', color: '#fff', fontSize: '13px', fontWeight: 800, cursor: 'pointer' }}
            >
              {saving ? 'Saving...' : event ? 'Update Event' : 'Create Tournament'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EventManager() {
  const { userData } = useAuth();
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [isSeeding, setIsSeeding] = useState(false);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState('This Year');

  const instituteId = userData?.instituteId || userData?.uid || 'default';

  // 1. Initial Firestore Check & Seed
  useEffect(() => {
    checkAndSeedFirestore(instituteId).catch(() => {});
  }, [instituteId]);

  // 2. Real-time Firestore Events Subscription
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'events'), (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      docs.sort((a, b) => (b.createdAt || b.eventDate || '').localeCompare(a.createdAt || a.eventDate || ''));
      setEvents(docs);
      setLoading(false);
    }, (err) => {
      console.warn('Events listener:', err);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // Manual Seed Handler
  const handleSeedDatabase = async () => {
    setIsSeeding(true);
    try {
      await checkAndSeedFirestore(instituteId);
      setActionMsg('✓ Live Firestore Database synced with real tournament records!');
      setTimeout(() => setActionMsg(''), 4000);
    } catch (err) {
      alert('Seeding error: ' + err.message);
    }
    setIsSeeding(false);
  };

  // Save Event Handler
  const handleSave = async (data, editId) => {
    setSaving(true);
    const payload = {
      ...data,
      instituteId,
      updatedAt: new Date().toISOString(),
    };
    try {
      if (editId) {
        await setDoc(doc(db, 'events', editId), payload, { merge: true });
        setActionMsg('✓ Event updated in Firestore successfully!');
      } else {
        payload.createdAt = new Date().toISOString();
        payload.currentParticipants = 0;
        await addDoc(collection(db, 'events'), payload);
        setActionMsg('✓ New tournament event created in Firestore!');
      }
      setShowModal(false);
      setEditingEvent(null);
      setTimeout(() => setActionMsg(''), 3500);
    } catch (err) {
      alert('Error saving event: ' + err.message);
    }
    setSaving(false);
  };

  // Delete Event Handler
  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this event from Firestore?')) return;
    try {
      await deleteDoc(doc(db, 'events', id));
      setActionMsg('✓ Event deleted from Firestore.');
      setTimeout(() => setActionMsg(''), 3000);
    } catch (err) {
      alert('Error deleting event: ' + err.message);
    }
  };

  // Launch live competition
  const handleLaunchLive = async (ev) => {
    if (!window.confirm(`Launch live arena for "${ev.title}"?`)) return;
    try {
      const compRef = doc(collection(db, 'competitions'));
      await setDoc(compRef, {
        title: ev.title,
        eventId: ev.id,
        duration: ev.duration || 600,
        difficulty: ev.difficulty || 'Medium',
        status: 'active',
        startTime: new Date().toISOString(),
      });
      await updateDoc(doc(db, 'events', ev.id), { status: EVENT_STATES.LIVE });
      navigate('/live');
    } catch (err) {
      navigate('/live');
    }
  };

  // Export Events CSV
  const handleExportReports = () => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + ["Title,Date,Time,Status,Participants,Prize,Fee", 
         ...events.map(e => `"${e.title}","${e.eventDate}","${e.eventTime}","${e.status}","${e.currentParticipants || 0}/${e.maxParticipants || 100}","${e.prize || 0}","${e.entryFee || 0}"`)
        ].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ZTypers_Events_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered & Sorted Events Table
  const filteredEvents = useMemo(() => {
    return events.filter(e => {
      // Tab filter
      if (activeTab === 'Live' && e.status !== 'live' && e.status !== EVENT_STATES.LIVE) return false;
      if (activeTab === 'Upcoming' && e.status !== 'registration_open' && e.status !== 'scheduled' && e.status !== 'registration_closed' && e.status !== 'published') return false;
      if (activeTab === 'Completed' && e.status !== 'completed' && e.status !== EVENT_STATES.COMPLETED) return false;
      if (activeTab === 'Cancelled' && e.status !== 'cancelled' && e.status !== EVENT_STATES.CANCELLED) return false;

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = (e.title || '').toLowerCase().includes(q);
        const matchesDesc = (e.description || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortOrder === 'newest') return (b.eventDate || '').localeCompare(a.eventDate || '');
      if (sortOrder === 'oldest') return (a.eventDate || '').localeCompare(b.eventDate || '');
      if (sortOrder === 'prize') return (b.prize || 0) - (a.prize || 0);
      if (sortOrder === 'participants') return (b.currentParticipants || 0) - (a.currentParticipants || 0);
      return 0;
    });
  }, [events, activeTab, searchQuery, sortOrder]);

  // Dynamic KPI Stats calculated from actual Firestore events
  const kpiStats = useMemo(() => {
    const totalEvents = events.length;
    const liveCount = events.filter(e => e.status === 'live' || e.status === EVENT_STATES.LIVE).length;
    const upcomingCount = events.filter(e => e.status === 'registration_open' || e.status === 'scheduled' || e.status === 'registration_closed' || e.status === 'published').length;
    const completedCount = events.filter(e => e.status === 'completed' || e.status === EVENT_STATES.COMPLETED).length;
    const totalParticipants = events.reduce((sum, e) => sum + (e.currentParticipants || 0), 0);

    return { totalEvents, liveCount, upcomingCount, completedCount, totalParticipants };
  }, [events]);

  // Donut Chart Analytics Data from actual counts
  const donutData = useMemo(() => {
    const total = kpiStats.totalEvents || 1;
    const livePercent = ((kpiStats.liveCount / total) * 100).toFixed(1);
    const upcomingPercent = ((kpiStats.upcomingCount / total) * 100).toFixed(1);
    const completedPercent = ((kpiStats.completedCount / total) * 100).toFixed(1);
    const cancelledPercent = (0).toFixed(1);

    return {
      datasets: [{
        data: [kpiStats.liveCount || 1, kpiStats.upcomingCount || 1, kpiStats.completedCount || 1, 0],
        backgroundColor: ['#10b981', '#f59e0b', '#3b82f6', '#94a3b8'],
        borderWidth: 0,
        cutout: '72%'
      }],
      percents: { livePercent, upcomingPercent, completedPercent, cancelledPercent }
    };
  }, [kpiStats]);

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
        title="Event Management | Z Typers Tournament Admin"
        description="Create, manage, and monitor all typing tournament events with real-time analytics."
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.1) 0%, rgba(79, 70, 229, 0.15) 100%)',
            border: '1px solid #ede9fe',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#6d28d9', fontSize: '22px'
          }}>
            📅
          </div>
          <div>
            <h1 style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
              Event Management
            </h1>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '3px 0 0 0', fontWeight: 500 }}>
              Create, manage and monitor all typing tournament events in real-time
            </p>
          </div>
        </div>

        {/* Top Right Admin Profile & Create Action */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button
            type="button"
            onClick={handleSeedDatabase}
            disabled={isSeeding}
            style={{
              height: '40px', padding: '0 14px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
              fontSize: '12.5px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '6px'
            }}
            title="Sync / Seed real database records to Firestore"
          >
            <FiRefreshCw size={14} className={isSeeding ? 'live-pulse' : ''} style={{ color: '#4f46e5' }} /> Sync Real DB
          </button>

          <div style={{
            position: 'relative', width: '40px', height: '40px', borderRadius: '12px',
            background: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center',
            justifyContent: 'center', color: '#475569', cursor: 'pointer'
          }}>
            <FiBell size={18} />
            <span style={{
              position: 'absolute', top: '-4px', right: '-4px', width: '18px', height: '18px',
              borderRadius: '50%', background: '#ef4444', color: '#ffffff', fontSize: '10px',
              fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              8
            </span>
          </div>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            background: '#ffffff', padding: '4px 12px 4px 6px',
            borderRadius: '9999px', border: '1px solid #e2e8f0', cursor: 'pointer'
          }}>
            <div style={{
              width: '32px', height: '32px', borderRadius: '50%',
              background: '#e0e7ff', color: '#4338ca', fontSize: '13px', fontWeight: 800,
              display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden'
            }}>
              👨‍💼
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                Vinkal Prajapati
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                Super Admin
              </div>
            </div>
            <FiChevronDown size={14} style={{ color: '#94a3b8' }} />
          </div>

          <button
            type="button"
            onClick={() => { setEditingEvent(null); setShowModal(true); }}
            style={{
              height: '42px', padding: '0 20px', borderRadius: '12px',
              background: '#2563eb', border: 'none', color: '#ffffff',
              fontSize: '13.5px', fontWeight: 800, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px',
              boxShadow: '0 4px 14px rgba(37, 99, 235, 0.25)'
            }}
          >
            <FiPlus size={18} /> Create New Event
          </button>
        </div>
      </div>

      {/* Action Toast Alert */}
      {actionMsg && (
        <div style={{
          padding: '12px 18px', background: '#ecfdf5', border: '1px solid #a7f3d0',
          color: '#065f46', borderRadius: '12px', marginBottom: '20px',
          fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <FiCheck /> {actionMsg}
        </div>
      )}

      {/* ════════════════════ 2. 5 TOP KPI STATS CARDS (DYNAMIC FIRESTORE) ════════════════════ */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px', marginBottom: '24px'
      }}>
        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiRadio />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Total Events</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.totalEvents}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', marginTop: '2px' }}>All Time in DB</div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiCheckCircle />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Live Events</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.liveCount}</div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#059669', marginTop: '2px' }}>Currently Running</div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#fffbeb', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiCalendar />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Upcoming Events</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.upcomingCount}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#d97706', marginTop: '2px' }}>Starting Soon</div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiFileText />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Completed Events</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.completedCount}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#2563eb', marginTop: '2px' }}>Finished</div>
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#fdf2f8', color: '#db2777', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiUsers />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Total Participants</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.totalParticipants.toLocaleString()}</div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#db2777', marginTop: '2px' }}>Across All Events</div>
          </div>
        </div>
      </div>

      {/* ════════════════════ 3. MAIN TWO-COLUMN GRID ════════════════════ */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 340px',
        gap: '24px', alignItems: 'start'
      }}>

        {/* ─── LEFT COLUMN (70%): ALL EVENTS TABLE CARD ─── */}
        <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
          
          <h2 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 16px 0', color: '#0f172a' }}>
            All Events
          </h2>

          {/* Subheader Toolbar */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginBottom: '20px', flexWrap: 'wrap', gap: '14px', borderBottom: '1px solid #f1f5f9', paddingBottom: '16px'
          }}>
            <div style={{ display: 'flex', gap: '18px' }}>
              {['All', 'Live', 'Upcoming', 'Completed', 'Cancelled'].map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  style={{
                    background: 'none', border: 'none', padding: '6px 0',
                    fontSize: '13.5px', fontWeight: activeTab === tab ? 800 : 600,
                    color: activeTab === tab ? '#2563eb' : '#64748b',
                    cursor: 'pointer', position: 'relative'
                  }}
                >
                  {tab}
                  {activeTab === tab && (
                    <div style={{ position: 'absolute', bottom: '-17px', left: 0, right: 0, height: '2.5px', background: '#2563eb', borderRadius: '9999px' }} />
                  )}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <FiSearch style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} size={14} />
                <input
                  type="text"
                  placeholder="Search events..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{
                    height: '36px', width: '180px', padding: '0 12px 0 34px',
                    borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '12.5px', outline: 'none'
                  }}
                />
              </div>

              <button
                type="button"
                style={{
                  height: '36px', padding: '0 12px', borderRadius: '10px',
                  background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                  fontSize: '12.5px', fontWeight: 700, cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: '6px'
                }}
              >
                <FiFilter size={13} style={{ color: '#2563eb' }} /> Filter
              </button>

              <select
                value={sortOrder}
                onChange={e => setSortOrder(e.target.value)}
                style={{
                  height: '36px', padding: '0 12px', borderRadius: '10px',
                  background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                  fontSize: '12.5px', fontWeight: 700, outline: 'none', cursor: 'pointer'
                }}
              >
                <option value="newest">Sort: Newest First</option>
                <option value="oldest">Sort: Oldest First</option>
                <option value="prize">Sort: Highest Prize</option>
                <option value="participants">Sort: Most Participants</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Event Details</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Status</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Participants</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Date & Time</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Duration</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Prize Pool</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((ev) => {
                  const isLive = ev.status === 'live' || ev.status === EVENT_STATES.LIVE;
                  const isUpcoming = ev.status === 'registration_open' || ev.status === 'scheduled' || ev.status === 'registration_closed' || ev.status === 'published';
                  const isCompleted = ev.status === 'completed' || ev.status === EVENT_STATES.COMPLETED;

                  let iconGlyph = '🏆';
                  let iconBg = '#eff6ff';
                  let iconColor = '#2563eb';

                  if (ev.iconType === 'broadcast' || isLive) {
                    iconGlyph = '((•))';
                    iconBg = '#f5f3ff';
                    iconColor = '#7c3aed';
                  } else if (ev.iconType === 'keyboard') {
                    iconGlyph = '⌨️';
                    iconBg = '#fdf2f8';
                    iconColor = '#db2777';
                  } else if (ev.iconType === 'code') {
                    iconGlyph = '</>';
                    iconBg = '#ecfdf5';
                    iconColor = '#059669';
                  } else if (ev.iconType === 'award') {
                    iconGlyph = '🏅';
                    iconBg = '#fffbeb';
                    iconColor = '#d97706';
                  } else if (ev.iconType === 'crown') {
                    iconGlyph = '👑';
                    iconBg = '#ede9fe';
                    iconColor = '#6d28d9';
                  }

                  return (
                    <tr
                      key={ev.id}
                      style={{ borderBottom: '1px solid #f8fafc', transition: 'background 0.15s ease' }}
                      onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={e => e.currentTarget.style.background = '#ffffff'}
                    >
                      <td style={{ padding: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{
                            width: '38px', height: '38px', borderRadius: '12px',
                            background: iconBg, color: iconColor, fontSize: '16px', fontWeight: 800,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                          }}>
                            {iconGlyph}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '13.5px' }}>
                                {ev.title}
                              </span>
                              {isLive && (
                                <span style={{
                                  background: '#ecfdf5', color: '#059669', fontSize: '10px', fontWeight: 800,
                                  padding: '1px 6px', borderRadius: '9999px', border: '1px solid #a7f3d0'
                                }}>
                                  ● LIVE
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px', fontWeight: 500 }}>
                              {ev.language || 'English'} • {ev.difficulty || 'Medium'} • {Math.round((ev.duration || 600) / 60)} Minutes
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px' }}>
                        {isLive ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#059669', fontSize: '12px', fontWeight: 800 }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#059669' }} /> Live
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>Ends in {ev.endsIn || '06:14'}</div>
                          </div>
                        ) : isUpcoming ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#d97706', fontSize: '12px', fontWeight: 800 }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#d97706' }} /> Upcoming
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>Starts in {ev.startsIn || '1h 45m'}</div>
                          </div>
                        ) : isCompleted ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#2563eb', fontSize: '12px', fontWeight: 800 }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#2563eb' }} /> Completed
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>Completed</div>
                          </div>
                        ) : (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#64748b', fontSize: '12px', fontWeight: 800 }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#94a3b8' }} /> Cancelled
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>Cancelled</div>
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#0f172a', fontWeight: 700 }}>
                          <FiUsers size={14} style={{ color: '#64748b' }} />
                          {ev.currentParticipants || 0} / {ev.maxParticipants || 100}
                        </div>
                      </td>

                      <td style={{ padding: '14px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{ev.eventDate || '23 Aug 2026'}</div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{ev.eventTime || '10:00 AM'}</div>
                      </td>

                      <td style={{ padding: '14px', fontWeight: 700, color: '#475569' }}>
                        {Math.round((ev.duration || 600) / 60)} Min
                      </td>

                      <td style={{ padding: '14px', fontWeight: 800, color: '#0f172a' }}>
                        {ev.prize ? `₹${Number(ev.prize).toLocaleString()}` : '—'}
                      </td>

                      <td style={{ padding: '14px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => isLive ? navigate('/live') : navigate('/admin/analytics')}
                            title="View Analytics / Live Arena"
                            style={{
                              width: '32px', height: '32px', borderRadius: '8px',
                              background: '#eff6ff', border: '1px solid #bfdbfe', color: '#2563eb',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                            }}
                          >
                            <FiBarChart2 size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => { setEditingEvent(ev); setShowModal(true); }}
                            title="Edit Event"
                            style={{
                              width: '32px', height: '32px', borderRadius: '8px',
                              background: '#eff6ff', border: '1px solid #bfdbfe', color: '#2563eb',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                            }}
                          >
                            <FiEdit2 size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(ev.id)}
                            title="Delete Event"
                            style={{
                              width: '32px', height: '32px', borderRadius: '8px',
                              background: '#fef2f2', border: '1px solid #fecaca', color: '#ef4444',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                            }}
                          >
                            <FiTrash2 size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setOpenMenuId(openMenuId === ev.id ? null : ev.id)}
                            title="More Actions"
                            style={{
                              width: '32px', height: '32px', borderRadius: '8px',
                              background: '#ffffff', border: '1px solid #e2e8f0', color: '#64748b',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                            }}
                          >
                            <FiMoreVertical size={14} />
                          </button>

                          {openMenuId === ev.id && (
                            <div style={{
                              position: 'absolute', right: 0, top: '38px', zIndex: 60,
                              width: '180px', background: '#ffffff', borderRadius: '12px',
                              border: '1px solid #e2e8f0', boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                              padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px', textAlign: 'left'
                            }}>
                              <button
                                onClick={() => { handleLaunchLive(ev); setOpenMenuId(null); }}
                                style={{ padding: '8px 12px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 700, color: '#059669', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '6px' }}
                              >
                                <FiPlay size={13} /> Launch Live Arena
                              </button>
                              <button
                                onClick={() => { navigate('/admin/enrollments'); setOpenMenuId(null); }}
                                style={{ padding: '8px 12px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '6px' }}
                              >
                                <FiUsers size={13} /> View Registrations
                              </button>
                              <button
                                onClick={() => { navigate('/compare'); setOpenMenuId(null); }}
                                style={{ padding: '8px 12px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '6px' }}
                              >
                                <FiBarChart2 size={13} /> Compare Contenders
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9',
            flexWrap: 'wrap', gap: '12px', fontSize: '12.5px', color: '#64748b'
          }}>
            <div>
              Showing 1 to {Math.min(7, filteredEvents.length)} of {events.length} events
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>&lt;</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 800, cursor: 'pointer' }}>1</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>2</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>3</button>
              <span style={{ display: 'flex', alignItems: 'center', padding: '0 4px', color: '#94a3b8' }}>...</span>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>4</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>&gt;</button>
            </div>
          </div>

        </div>

        {/* ─── RIGHT COLUMN (30%): 4 METRIC & ACTION CARDS ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Event Analytics <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>(All Time)</span>
              </h3>
              <select
                value={analyticsTimeframe}
                onChange={e => setAnalyticsTimeframe(e.target.value)}
                style={{ fontSize: '11.5px', fontWeight: 700, border: '1px solid #cbd5e1', borderRadius: '8px', padding: '3px 8px', outline: 'none' }}
              >
                <option value="This Year">This Year</option>
                <option value="This Month">This Month</option>
                <option value="All Time">All Time</option>
              </select>
            </div>

            <div style={{ position: 'relative', width: '160px', height: '160px', margin: '0 auto 16px auto' }}>
              <Doughnut data={donutData} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }} />
              <div style={{
                position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', pointerEvents: 'none'
              }}>
                <span style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{kpiStats.totalEvents}</span>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, marginTop: '2px' }}>Total</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} /> Live Events
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{kpiStats.liveCount} ({donutData.percents.livePercent}%)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#f59e0b' }} /> Upcoming
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{kpiStats.upcomingCount} ({donutData.percents.upcomingPercent}%)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#3b82f6' }} /> Completed
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{kpiStats.completedCount} ({donutData.percents.completedPercent}%)</span>
              </div>
            </div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Recent Activity
              </h3>
              <span style={{ fontSize: '12px', color: '#2563eb', fontWeight: 700, cursor: 'pointer' }}>
                View All
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  ⚡
                </div>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    National Speed Typing Championship 2026 started
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>10 min ago</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  👥
                </div>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    45 participants joined in Inter Institute Typing Battle
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>25 min ago</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  🎯
                </div>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    New top score in Pro Typing League by Aman Verma - 98 WPM
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>1 hour ago</div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '22px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 14px 0', color: '#0f172a' }}>
              Quick Actions
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              <button
                type="button"
                onClick={() => { setEditingEvent(null); setShowModal(true); }}
                style={{ padding: '12px 6px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontSize: '11px', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <FiCalendar style={{ color: '#2563eb' }} size={16} /> Create Event
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/students')}
                style={{ padding: '12px 6px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontSize: '11px', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <FiUsers style={{ color: '#059669' }} size={16} /> Import Students
              </button>

              <button
                type="button"
                onClick={() => navigate('/winners')}
                style={{ padding: '12px 6px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontSize: '11px', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <FiAward style={{ color: '#d97706' }} size={16} /> Certificates
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin')}
                style={{ padding: '12px 6px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontSize: '11px', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <FiSettings style={{ color: '#7c3aed' }} size={16} /> Settings
              </button>

              <button
                type="button"
                onClick={() => alert('Announcement broadcast modal.')}
                style={{ padding: '12px 6px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontSize: '11px', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <FiVolume2 style={{ color: '#ea580c' }} size={16} /> Broadcast
              </button>

              <button
                type="button"
                onClick={handleExportReports}
                style={{ padding: '12px 6px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontSize: '11px', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <FiDownload style={{ color: '#2563eb' }} size={16} /> Export CSV
              </button>
            </div>
          </div>

          <div style={{
            background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0',
            padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
          }}>
            <div>
              <h3 style={{ fontSize: '14px', fontWeight: 800, margin: '0 0 2px 0', color: '#0f172a' }}>
                Need Help?
              </h3>
              <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 10px 0' }}>
                Check our tournament documentation
              </p>
              <button
                type="button"
                onClick={() => alert('Z Typers Tournament Management Documentation & Help Center')}
                style={{
                  padding: '6px 14px', borderRadius: '8px', background: '#2563eb',
                  border: 'none', color: '#ffffff', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer'
                }}
              >
                View Docs
              </button>
            </div>

            <div style={{
              width: '46px', height: '46px', borderRadius: '50%',
              background: '#e0e7ff', color: '#4338ca', fontSize: '24px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              🎧
            </div>
          </div>

        </div>

      </div>

      {showModal && (
        <EventModal
          event={editingEvent}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditingEvent(null); }}
          saving={saving}
        />
      )}

    </div>
  );
}
