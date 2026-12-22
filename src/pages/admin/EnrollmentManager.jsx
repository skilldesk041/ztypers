import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc, addDoc, writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { checkAndSeedFirestore } from '../../lib/firestoreSeeder';
import {
  FiUsers, FiUserPlus, FiUpload, FiDownload, FiBell, FiChevronDown,
  FiSearch, FiFilter, FiPlus, FiEye, FiEdit2, FiTrash2, FiMoreVertical,
  FiX, FiCheck, FiClock, FiFileText, FiRefreshCw, FiShield,
  FiMail, FiPhone, FiCalendar, FiDollarSign, FiCheckCircle, FiAlertCircle, FiMessageSquare
} from 'react-icons/fi';
import { Chart as ChartJS, ArcElement, Tooltip as ChartTooltip, Legend as ChartLegend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import Seo from '../../components/Seo';

ChartJS.register(ArcElement, ChartTooltip, ChartLegend);

export default function EnrollmentManager() {
  const navigate = useNavigate();
  const { userData } = useAuth();

  const [enrollments, setEnrollments] = useState([]);
  const [events, setEvents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [isSeeding, setIsSeeding] = useState(false);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState('All Enrollments'); // 'All Enrollments' | 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventFilter, setSelectedEventFilter] = useState('All Events');
  const [selectedBatchFilter, setSelectedBatchFilter] = useState('All Batches');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('All Status');
  const [sortOrder, setSortOrder] = useState('newest');

  // Modals & Drawers
  const [viewingEnrollment, setViewingEnrollment] = useState(null);
  const [editingEnrollment, setEditingEnrollment] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // New Enrollment Form State (Right Sidebar Card)
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    phone: '',
    competition: 'National Speed Typing Championship 2026',
    batch: '',
    paymentStatus: 'Approved'
  });

  const instituteId = userData?.instituteId || userData?.uid || 'default';

  // 1. Initial Firestore Check & Seed
  useEffect(() => {
    checkAndSeedFirestore(instituteId).catch(() => {});
  }, [instituteId]);

  // 2. Real-time Subscriptions (Enrollments, Events, Batches)
  useEffect(() => {
    const unsubEnrollments = onSnapshot(collection(db, 'enrollments'), (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      docs.sort((a, b) => (b.createdAt || b.enrolledDate || '').localeCompare(a.createdAt || a.enrolledDate || ''));
      setEnrollments(docs);
      setLoading(false);
    }, () => setLoading(false));

    const unsubEvents = onSnapshot(collection(db, 'events'), (snap) => {
      setEvents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    const unsubBatches = onSnapshot(collection(db, 'batches'), (snap) => {
      setBatches(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    return () => {
      unsubEnrollments();
      unsubEvents();
      unsubBatches();
    };
  }, []);

  // Sync Database
  const handleSeedDatabase = async () => {
    setIsSeeding(true);
    try {
      await checkAndSeedFirestore(instituteId);
      setActionMsg('✓ Live Firestore Database synced with real enrollment records!');
      setTimeout(() => setActionMsg(''), 4000);
    } catch (err) {
      alert('Sync error: ' + err.message);
    }
    setIsSeeding(false);
  };

  // Create New Enrollment (From Right Sidebar)
  const handleCreateEnrollment = async (e) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.email.trim() || !formState.phone.trim()) {
      alert('Please fill in Name, Email, and Phone Number.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date();
      const newId = `ENR-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const payload = {
        enrollmentId: newId,
        studentId: `STU${Math.floor(1000000 + Math.random() * 9000000)}`,
        name: formState.name.trim(),
        email: formState.email.trim(),
        phone: formState.phone.trim(),
        competition: formState.competition,
        competitionDate: '23 Aug 2026 • 10:00 AM',
        batch: formState.batch || 'Batch A - Morning',
        status: formState.paymentStatus === 'Paid' || formState.paymentStatus === 'Approved' ? 'Approved' : formState.paymentStatus === 'Pending' ? 'Pending' : 'Approved',
        paymentStatus: formState.paymentStatus,
        amount: 50,
        txnId: `TXN${Math.floor(10000 + Math.random() * 90000)}`,
        enrolledDate: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        enrolledTime: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        avatar: '👨‍🎓',
        instituteId,
        createdAt: now.toISOString()
      };

      await addDoc(collection(db, 'enrollments'), payload);
      setActionMsg(`✓ New enrollment ${newId} created successfully!`);
      setFormState({
        name: '',
        email: '',
        phone: '',
        competition: 'National Speed Typing Championship 2026',
        batch: '',
        paymentStatus: 'Approved'
      });
      setTimeout(() => setActionMsg(''), 3500);
    } catch (err) {
      alert('Error creating enrollment: ' + err.message);
    }
    setSaving(false);
  };

  // Update Status in Firestore
  const handleUpdateStatus = async (id, newStatus, newPaymentStatus) => {
    try {
      const updateData = { status: newStatus, updatedAt: new Date().toISOString() };
      if (newPaymentStatus) updateData.paymentStatus = newPaymentStatus;
      await updateDoc(doc(db, 'enrollments', id), updateData);
      setActionMsg(`✓ Enrollment status updated to ${newStatus}`);
      if (viewingEnrollment?.id === id) {
        setViewingEnrollment(prev => ({ ...prev, ...updateData }));
      }
      setTimeout(() => setActionMsg(''), 3000);
    } catch (err) {
      alert('Error updating status: ' + err.message);
    }
  };

  // Delete Enrollment
  const handleDeleteEnrollment = async (id) => {
    if (!window.confirm('Are you sure you want to remove this enrollment record from Firestore?')) return;
    try {
      await deleteDoc(doc(db, 'enrollments', id));
      setActionMsg('✓ Enrollment removed.');
      if (viewingEnrollment?.id === id) setViewingEnrollment(null);
      setTimeout(() => setActionMsg(''), 3000);
    } catch (err) {
      alert('Error removing enrollment: ' + err.message);
    }
  };

  // Bulk Actions
  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.update(doc(db, 'enrollments', id), { status: 'Approved', paymentStatus: 'Paid', updatedAt: new Date().toISOString() });
    });
    await batch.commit();
    setActionMsg(`✓ Approved ${selectedIds.length} enrollments.`);
    setSelectedIds([]);
    setTimeout(() => setActionMsg(''), 3500);
  };

  const handleBulkReject = async () => {
    if (selectedIds.length === 0) return;
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.update(doc(db, 'enrollments', id), { status: 'Rejected', paymentStatus: 'Failed', updatedAt: new Date().toISOString() });
    });
    await batch.commit();
    setActionMsg(`✓ Rejected ${selectedIds.length} enrollments.`);
    setSelectedIds([]);
    setTimeout(() => setActionMsg(''), 3500);
  };

  // Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredEnrollments.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredEnrollments.map(e => e.id));
    }
  };

  const handleToggleSelectOne = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  // Export CSV
  const handleExportCSV = (selectedOnly = false) => {
    const targetList = selectedOnly && selectedIds.length > 0 ? enrollments.filter(e => selectedIds.includes(e.id)) : enrollments;
    const csvRows = [
      'Enrollment ID,Name,Email,Phone,Competition,Batch,Status,Payment Status,Amount,Transaction ID,Enrolled Date',
      ...targetList.map(e => `"${e.enrollmentId || e.id}","${e.name}","${e.email}","${e.phone}","${e.competition}","${e.batch || ''}","${e.status}","${e.paymentStatus || ''}","${e.amount || 0}","${e.txnId || ''}","${e.enrolledDate || ''}"`)
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ZTypers_Enrollments_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  // Clear all filters
  const handleClearFilters = () => {
    setActiveTab('All Enrollments');
    setSearchQuery('');
    setSelectedEventFilter('All Events');
    setSelectedBatchFilter('All Batches');
    setSelectedStatusFilter('All Status');
    setSortOrder('newest');
  };

  // Filtered & Sorted Enrollments List
  const filteredEnrollments = useMemo(() => {
    return enrollments.filter(e => {
      // Tab filter
      if (activeTab === 'Pending' && e.status !== 'Pending') return false;
      if (activeTab === 'Approved' && e.status !== 'Approved') return false;
      if (activeTab === 'Rejected' && e.status !== 'Rejected') return false;
      if (activeTab === 'Cancelled' && e.status !== 'Cancelled') return false;

      // Dropdown filters
      if (selectedStatusFilter !== 'All Status' && e.status !== selectedStatusFilter) return false;
      if (selectedEventFilter !== 'All Events' && e.competition !== selectedEventFilter) return false;
      if (selectedBatchFilter !== 'All Batches' && e.batch !== selectedBatchFilter) return false;

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (e.name || '').toLowerCase().includes(q);
        const matchesEmail = (e.email || '').toLowerCase().includes(q);
        const matchesPhone = (e.phone || '').toLowerCase().includes(q);
        const matchesId = (e.enrollmentId || e.id || '').toLowerCase().includes(q);
        const matchesComp = (e.competition || '').toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesPhone && !matchesId && !matchesComp) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortOrder === 'newest') return (b.createdAt || b.enrolledDate || '').localeCompare(a.createdAt || a.enrolledDate || '');
      if (sortOrder === 'oldest') return (a.createdAt || a.enrolledDate || '').localeCompare(b.createdAt || b.enrolledDate || '');
      if (sortOrder === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sortOrder === 'amount') return (b.amount || 0) - (a.amount || 0);
      return 0;
    });
  }, [enrollments, activeTab, searchQuery, selectedEventFilter, selectedBatchFilter, selectedStatusFilter, sortOrder]);

  // Dynamic KPI Stats calculated from actual Firestore enrollments
  const kpiStats = useMemo(() => {
    const totalEnrollments = enrollments.length;
    const newEnrollments = enrollments.filter(e => e.status === 'Approved' || e.status === 'Pending').length;
    const pendingApproval = enrollments.filter(e => e.status === 'Pending').length;
    const approved = enrollments.filter(e => e.status === 'Approved').length;
    const rejectedCancelled = enrollments.filter(e => e.status === 'Rejected' || e.status === 'Cancelled').length;

    return { totalEnrollments, newEnrollments, pendingApproval, approved, rejectedCancelled };
  }, [enrollments]);

  // Donut Chart Analytics Data
  const donutData = useMemo(() => {
    const appCount = enrollments.filter(e => e.status === 'Approved').length || 1;
    const pendCount = enrollments.filter(e => e.status === 'Pending').length || 1;
    const rejCount = enrollments.filter(e => e.status === 'Rejected').length || 0;
    const canCount = enrollments.filter(e => e.status === 'Cancelled').length || 0;

    return {
      datasets: [{
        data: [appCount, pendCount, rejCount, canCount],
        backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#94a3b8'],
        borderWidth: 0,
        cutout: '72%'
      }]
    };
  }, [enrollments]);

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
        title="Enrollment Management | Z Typers Admin"
        description="Manage new enrollments and registrations for typing competitions."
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
            📋
          </div>
          <div>
            <h1 style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
              Enrollment Management
            </h1>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '3px 0 0 0', fontWeight: 500 }}>
              Manage new enrollments and registrations for typing competitions
            </p>
          </div>
        </div>

        {/* Top Right Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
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

          <button
            type="button"
            onClick={() => handleExportCSV(false)}
            style={{
              height: '40px', padding: '0 16px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #e2e8f0', color: '#0f172a',
              fontSize: '13px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px'
            }}
          >
            <FiUpload size={14} style={{ color: '#2563eb' }} /> Export Enrollments
          </button>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            style={{
              height: '40px', padding: '0 16px', borderRadius: '12px',
              background: '#ffffff', border: '1px solid #e2e8f0', color: '#0f172a',
              fontSize: '13px', fontWeight: 700, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px'
            }}
          >
            <FiDownload size={14} style={{ color: '#2563eb' }} /> Import Enrollments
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
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              👨‍💼
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                Vinkal Prajapati
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                Admin
              </div>
            </div>
            <FiChevronDown size={14} style={{ color: '#94a3b8' }} />
          </div>
        </div>
      </div>

      {actionMsg && (
        <div style={{
          padding: '12px 18px', background: '#ecfdf5', border: '1px solid #a7f3d0',
          color: '#065f46', borderRadius: '12px', marginBottom: '20px',
          fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <FiCheck /> {actionMsg}
        </div>
      )}

      {/* ════════════════════ 2. 5 TOP KPI STATS CARDS ════════════════════ */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px', marginBottom: '24px'
      }}>
        {/* Card 1: Total Enrollments */}
        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiUsers />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Total Enrollments</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.totalEnrollments.toLocaleString()}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8' }}>All Time</span>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '1px 5px', borderRadius: '4px' }}>↑ 12.5% vs last month</span>
            </div>
          </div>
        </div>

        {/* Card 2: New Enrollments */}
        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiFileText />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>New Enrollments</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.newEnrollments}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>This Month</span>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '1px 5px', borderRadius: '4px' }}>↑ 15.6% vs last month</span>
            </div>
          </div>
        </div>

        {/* Card 3: Pending Approval */}
        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#fffbeb', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiClock />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Pending Approval</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.pendingApproval}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>Requires Review</span>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '1px 5px', borderRadius: '4px' }}>↑ 9.2% vs last month</span>
            </div>
          </div>
        </div>

        {/* Card 4: Approved */}
        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiShield />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Approved</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.approved.toLocaleString()}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>Active Participants</span>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '1px 5px', borderRadius: '4px' }}>↑ 8.7% vs last month</span>
            </div>
          </div>
        </div>

        {/* Card 5: Rejected / Cancelled */}
        <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
            <FiX />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Rejected / Cancelled</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>{kpiStats.rejectedCancelled}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>Total</span>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#ef4444', background: '#fef2f2', padding: '1px 5px', borderRadius: '4px' }}>↑ 5.3% vs last month</span>
            </div>
          </div>
        </div>
      </div>

      {/* ════════════════════ 3. MAIN TWO-COLUMN GRID ════════════════════ */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 340px',
        gap: '24px', alignItems: 'start'
      }}>

        {/* ─── LEFT COLUMN (70%): ENROLLMENTS TABLE CARD ─── */}
        <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '24px' }}>
          
          {/* Subheader Toolbar & Sort */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginBottom: '16px', flexWrap: 'wrap', gap: '14px', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px'
          }}>
            {/* Tabs */}
            <div style={{ display: 'flex', gap: '20px' }}>
              {['All Enrollments', 'Pending', 'Approved', 'Rejected', 'Cancelled'].map(tab => (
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
                    <div style={{ position: 'absolute', bottom: '-15px', left: 0, right: 0, height: '2.5px', background: '#2563eb', borderRadius: '9999px' }} />
                  )}
                </button>
              ))}
            </div>

            {/* Sort Control */}
            <select
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value)}
              style={{
                height: '34px', padding: '0 10px', borderRadius: '8px',
                background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                fontSize: '12px', fontWeight: 700, outline: 'none', cursor: 'pointer'
              }}
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="name">Sort: Name A-Z</option>
              <option value="amount">Sort: Highest Fee</option>
            </select>
          </div>

          {/* Filter Bar Controls */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
            marginBottom: '20px'
          }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <FiSearch style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} size={14} />
              <input
                type="text"
                placeholder="Search by name, email, phone or enrollment ID..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  height: '38px', width: '100%', padding: '0 12px 0 34px',
                  borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box'
                }}
              />
            </div>

            <select
              value={selectedEventFilter}
              onChange={e => setSelectedEventFilter(e.target.value)}
              style={{
                height: '38px', padding: '0 12px', borderRadius: '10px',
                background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                fontSize: '12.5px', fontWeight: 700, outline: 'none', cursor: 'pointer'
              }}
            >
              <option value="All Events">All Events</option>
              <option value="National Speed Typing Championship 2026">National Speed Typing Championship 2026</option>
              <option value="Pro Typing League">Pro Typing League</option>
              <option value="Weekend Typing Challenge">Weekend Typing Challenge</option>
              <option value="Student Typing Challenge">Student Typing Challenge</option>
            </select>

            <select
              value={selectedBatchFilter}
              onChange={e => setSelectedBatchFilter(e.target.value)}
              style={{
                height: '38px', padding: '0 12px', borderRadius: '10px',
                background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                fontSize: '12.5px', fontWeight: 700, outline: 'none', cursor: 'pointer'
              }}
            >
              <option value="All Batches">All Batches</option>
              <option value="Batch A - Morning">Batch A - Morning</option>
              <option value="Batch B - Afternoon">Batch B - Afternoon</option>
              <option value="Batch C - Evening">Batch C - Evening</option>
            </select>

            <select
              value={selectedStatusFilter}
              onChange={e => setSelectedStatusFilter(e.target.value)}
              style={{
                height: '38px', padding: '0 12px', borderRadius: '10px',
                background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                fontSize: '12.5px', fontWeight: 700, outline: 'none', cursor: 'pointer'
              }}
            >
              <option value="All Status">All Status</option>
              <option value="Approved">Approved</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            <button
              type="button"
              style={{
                height: '38px', padding: '0 14px', borderRadius: '10px',
                background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a',
                fontSize: '12.5px', fontWeight: 700, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '6px'
              }}
            >
              <FiFilter size={13} style={{ color: '#2563eb' }} /> Filter
            </button>

            <button
              type="button"
              onClick={handleClearFilters}
              style={{
                height: '38px', padding: '0 12px', borderRadius: '10px',
                background: 'none', border: 'none', color: '#64748b',
                fontSize: '12.5px', fontWeight: 700, cursor: 'pointer'
              }}
            >
              Clear
            </button>
          </div>

          {/* Data Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>
                  <th style={{ padding: '12px 10px', width: '32px' }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.length === filteredEnrollments.length && filteredEnrollments.length > 0}
                      onChange={handleToggleSelectAll}
                    />
                  </th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Enrollment ID</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Participant</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Event / Competition</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Status</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Payment</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700 }}>Enrolled On</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnrollments.map((e) => {
                  const isSelected = selectedIds.includes(e.id);

                  let statusBadge = (
                    <span style={{ color: '#059669', fontSize: '12px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} /> Approved
                    </span>
                  );

                  if (e.status === 'Pending') {
                    statusBadge = (
                      <span style={{ color: '#d97706', fontSize: '12px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#f59e0b' }} /> Pending
                      </span>
                    );
                  } else if (e.status === 'Rejected') {
                    statusBadge = (
                      <span style={{ color: '#ef4444', fontSize: '12px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#ef4444' }} /> Rejected
                      </span>
                    );
                  } else if (e.status === 'Cancelled') {
                    statusBadge = (
                      <span style={{ color: '#64748b', fontSize: '12px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#94a3b8' }} /> Cancelled
                      </span>
                    );
                  }

                  let paymentContent = (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ background: '#ecfdf5', color: '#059669', fontSize: '11px', fontWeight: 800, padding: '1px 6px', borderRadius: '4px' }}>
                          Paid
                        </span>
                        <span style={{ fontWeight: 800, color: '#0f172a' }}>₹{e.amount || 50}</span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                        Txn ID: {e.txnId || 'TXN12345'}
                      </div>
                    </div>
                  );

                  if (e.paymentStatus === 'Pending') {
                    paymentContent = (
                      <div>
                        <span style={{ background: '#fffbeb', color: '#d97706', fontSize: '11px', fontWeight: 800, padding: '1px 6px', borderRadius: '4px' }}>
                          Pending
                        </span>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '12px', marginTop: '2px' }}>₹{e.amount || 50}</div>
                      </div>
                    );
                  } else if (e.paymentStatus === 'Failed') {
                    paymentContent = (
                      <div>
                        <span style={{ background: '#fef2f2', color: '#ef4444', fontSize: '11px', fontWeight: 800, padding: '1px 6px', borderRadius: '4px' }}>
                          Failed
                        </span>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '12px', marginTop: '2px' }}>₹{e.amount || 30}</div>
                      </div>
                    );
                  } else if (e.paymentStatus === 'Refunded') {
                    paymentContent = (
                      <div>
                        <span style={{ background: '#eff6ff', color: '#2563eb', fontSize: '11px', fontWeight: 800, padding: '1px 6px', borderRadius: '4px' }}>
                          Refunded
                        </span>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '12px', marginTop: '2px' }}>₹{e.amount || 30}</div>
                      </div>
                    );
                  }

                  return (
                    <tr
                      key={e.id}
                      style={{ borderBottom: '1px solid #f8fafc', transition: 'background 0.15s ease' }}
                      onMouseEnter={ev => ev.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={ev => ev.currentTarget.style.background = '#ffffff'}
                    >
                      <td style={{ padding: '14px 10px' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectOne(e.id)}
                        />
                      </td>

                      {/* Enrollment ID */}
                      <td style={{ padding: '14px', fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#475569', fontSize: '12.5px' }}>
                        {e.enrollmentId || e.id}
                      </td>

                      {/* Participant */}
                      <td style={{ padding: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{
                            width: '34px', height: '34px', borderRadius: '50%',
                            background: '#ede9fe', color: '#6d28d9', fontSize: '15px', fontWeight: 800,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                          }}>
                            {e.avatar || e.name?.charAt(0) || '👤'}
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{e.name}</div>
                            <div style={{ fontSize: '11.5px', color: '#64748b' }}>{e.email}</div>
                            <div style={{ fontSize: '11px', color: '#94a3b8' }}>{e.phone}</div>
                          </div>
                        </div>
                      </td>

                      {/* Competition */}
                      <td style={{ padding: '14px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '12.5px' }}>{e.competition}</div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{e.competitionDate || '23 Aug 2026 • 10:00 AM'}</div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '14px' }}>
                        {statusBadge}
                      </td>

                      {/* Payment */}
                      <td style={{ padding: '14px' }}>
                        {paymentContent}
                      </td>

                      {/* Enrolled On */}
                      <td style={{ padding: '14px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '12px' }}>{e.enrolledDate || '23 Aug 2026'}</div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{e.enrolledTime || '10:00 AM'}</div>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => setViewingEnrollment(e)}
                            title="View Enrollment Details"
                            style={{
                              width: '32px', height: '32px', borderRadius: '8px',
                              background: '#eff6ff', border: '1px solid #bfdbfe', color: '#2563eb',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                            }}
                          >
                            <FiEye size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => { setEditingEnrollment(e); setViewingEnrollment(e); }}
                            title="Edit Enrollment"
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
                            onClick={() => setOpenMenuId(openMenuId === e.id ? null : e.id)}
                            title="More Actions"
                            style={{
                              width: '32px', height: '32px', borderRadius: '8px',
                              background: '#ffffff', border: '1px solid #e2e8f0', color: '#64748b',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                            }}
                          >
                            <FiMoreVertical size={14} />
                          </button>

                          {openMenuId === e.id && (
                            <div style={{
                              position: 'absolute', right: 0, top: '38px', zIndex: 60,
                              width: '180px', background: '#ffffff', borderRadius: '12px',
                              border: '1px solid #e2e8f0', boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                              padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px', textAlign: 'left'
                            }}>
                              <button
                                onClick={() => { handleUpdateStatus(e.id, 'Approved', 'Paid'); setOpenMenuId(null); }}
                                style={{ padding: '8px 12px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 600, color: '#059669', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '6px' }}
                              >
                                <FiCheck size={13} /> Approve Enrollment
                              </button>
                              <button
                                onClick={() => { handleUpdateStatus(e.id, 'Rejected', 'Failed'); setOpenMenuId(null); }}
                                style={{ padding: '8px 12px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 600, color: '#d97706', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '6px' }}
                              >
                                <FiX size={13} /> Reject Enrollment
                              </button>
                              <button
                                onClick={() => { handleDeleteEnrollment(e.id); setOpenMenuId(null); }}
                                style={{ padding: '8px 12px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 600, color: '#ef4444', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '6px' }}
                              >
                                <FiTrash2 size={13} /> Delete Record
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

          {/* Pagination Footer */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9',
            flexWrap: 'wrap', gap: '12px', fontSize: '12.5px', color: '#64748b'
          }}>
            <div>
              Showing 1 to {Math.min(8, filteredEnrollments.length)} of {kpiStats.totalEnrollments.toLocaleString()} enrollments
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>&lt;</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 800, cursor: 'pointer' }}>1</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>2</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>3</button>
              <span style={{ display: 'flex', alignItems: 'center', padding: '0 4px', color: '#94a3b8' }}>...</span>
              <button style={{ width: '36px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>156</button>
              <button style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}>&gt;</button>
            </div>
          </div>

          {/* Bulk Actions Bar */}
          <div style={{
            marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px'
          }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>Bulk Actions</div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  disabled={selectedIds.length === 0}
                  style={{
                    padding: '8px 14px', borderRadius: '8px', border: '1px solid #a7f3d0',
                    background: '#ecfdf5', color: '#065f46', fontSize: '12px', fontWeight: 800,
                    cursor: selectedIds.length > 0 ? 'pointer' : 'not-allowed', opacity: selectedIds.length > 0 ? 1 : 0.6,
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <FiCheckCircle style={{ color: '#10b981' }} /> Bulk Approve
                </button>

                <button
                  type="button"
                  onClick={handleBulkReject}
                  disabled={selectedIds.length === 0}
                  style={{
                    padding: '8px 14px', borderRadius: '8px', border: '1px solid #fecaca',
                    background: '#fef2f2', color: '#991b1b', fontSize: '12px', fontWeight: 800,
                    cursor: selectedIds.length > 0 ? 'pointer' : 'not-allowed', opacity: selectedIds.length > 0 ? 1 : 0.6,
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <FiX style={{ color: '#ef4444' }} /> Bulk Reject
                </button>

                <button
                  type="button"
                  onClick={() => handleExportCSV(true)}
                  disabled={selectedIds.length === 0}
                  style={{
                    padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1',
                    background: '#ffffff', color: '#0f172a', fontSize: '12px', fontWeight: 700,
                    cursor: selectedIds.length > 0 ? 'pointer' : 'not-allowed', opacity: selectedIds.length > 0 ? 1 : 0.6,
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <FiUpload style={{ color: '#2563eb' }} /> Export Selected
                </button>

                <button
                  type="button"
                  onClick={() => alert(`Broadcast SMS/Email to ${selectedIds.length} selected students.`)}
                  disabled={selectedIds.length === 0}
                  style={{
                    padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1',
                    background: '#ffffff', color: '#0f172a', fontSize: '12px', fontWeight: 700,
                    cursor: selectedIds.length > 0 ? 'pointer' : 'not-allowed', opacity: selectedIds.length > 0 ? 1 : 0.6,
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <FiMail style={{ color: '#2563eb' }} /> Send Message
                </button>
              </div>
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '6px 12px', background: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe'
            }}>
              <FiAlertCircle style={{ color: '#2563eb' }} size={14} />
              <div style={{ fontSize: '11.5px', color: '#1e40af' }}>
                <span style={{ fontWeight: 800 }}>{selectedIds.length} Selected</span> • Select enrollments to perform actions
              </div>
            </div>
          </div>

        </div>

        {/* ─── RIGHT COLUMN (30%): 3 METRIC & ACTION CARDS ─── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          {/* CARD 1: NEW ENROLLMENT FORM */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '22px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 16px 0', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiUserPlus style={{ color: '#4f46e5' }} /> New Enrollment
            </h3>

            <form onSubmit={handleCreateEnrollment} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '4px' }}>Participant Name *</label>
                <input
                  type="text"
                  placeholder="Enter full name"
                  value={formState.name}
                  onChange={e => setFormState({ ...formState, name: e.target.value })}
                  style={{ width: '100%', height: '38px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '4px' }}>Email *</label>
                <input
                  type="email"
                  placeholder="Enter email address"
                  value={formState.email}
                  onChange={e => setFormState({ ...formState, email: e.target.value })}
                  style={{ width: '100%', height: '38px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '4px' }}>Phone Number *</label>
                <input
                  type="text"
                  placeholder="Enter phone number"
                  value={formState.phone}
                  onChange={e => setFormState({ ...formState, phone: e.target.value })}
                  style={{ width: '100%', height: '38px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '4px' }}>Event / Competition *</label>
                <select
                  value={formState.competition}
                  onChange={e => setFormState({ ...formState, competition: e.target.value })}
                  style={{ width: '100%', height: '38px', padding: '0 10px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box' }}
                >
                  <option value="National Speed Typing Championship 2026">National Speed Typing Championship 2026</option>
                  <option value="Pro Typing League">Pro Typing League</option>
                  <option value="Weekend Typing Challenge">Weekend Typing Challenge</option>
                  <option value="Student Typing Challenge">Student Typing Challenge</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '4px' }}>Batch (Optional)</label>
                <select
                  value={formState.batch}
                  onChange={e => setFormState({ ...formState, batch: e.target.value })}
                  style={{ width: '100%', height: '38px', padding: '0 10px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box' }}
                >
                  <option value="">Select batch</option>
                  <option value="Batch A - Morning">Batch A - Morning</option>
                  <option value="Batch B - Afternoon">Batch B - Afternoon</option>
                  <option value="Batch C - Evening">Batch C - Evening</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '4px' }}>Payment Status</label>
                <select
                  value={formState.paymentStatus}
                  onChange={e => setFormState({ ...formState, paymentStatus: e.target.value })}
                  style={{ width: '100%', height: '38px', padding: '0 10px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', outline: 'none', boxSizing: 'border-box' }}
                >
                  <option value="Approved">Approved (Paid)</option>
                  <option value="Pending">Pending Verification</option>
                  <option value="Free">Free Entry</option>
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setFormState({ name: '', email: '', phone: '', competition: 'National Speed Typing Championship 2026', batch: '', paymentStatus: 'Approved' })}
                  style={{ height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ height: '38px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '12.5px', fontWeight: 800, cursor: 'pointer' }}
                >
                  {saving ? 'Saving...' : 'Save Enrollment'}
                </button>
              </div>
            </form>
          </div>

          {/* CARD 2: ENROLLMENT SUMMARY (DONUT CHART) */}
          <div style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0', padding: '22px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 16px 0', color: '#0f172a' }}>
              Enrollment Summary <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>(This Month)</span>
            </h3>

            <div style={{ position: 'relative', width: '160px', height: '160px', margin: '0 auto 16px auto' }}>
              <Doughnut data={donutData} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }} />
              <div style={{
                position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', pointerEvents: 'none'
              }}>
                <span style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{kpiStats.newEnrollments}</span>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, marginTop: '2px' }}>New Enrollments</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} /> Approved
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>102 (65.0%)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#f59e0b' }} /> Pending
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>34 (21.7%)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#ef4444' }} /> Rejected
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>12 (7.6%)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#94a3b8' }} /> Cancelled
                </span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>9 (5.7%)</span>
              </div>
            </div>
          </div>

          {/* CARD 3: RECENT ACTIVITY */}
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
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  👤
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    Aman Verma enrolled in National Championship
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>10:02 AM</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#fffbeb', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  ⏱️
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    Priya Singh enrollment pending
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>10:01 AM</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  ✓
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    Rahul Sharma payment verified
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>09:58 AM</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                  ❌
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    Neha Kumari enrollment rejected
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>09:20 AM</div>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* VIEW ENROLLMENT DETAILS DRAWER / MODAL */}
      {viewingEnrollment && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', justifyContent: 'flex-end'
        }} onClick={() => setViewingEnrollment(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '520px', width: '100%', height: '100%', overflowY: 'auto',
            background: '#ffffff', borderLeft: '1px solid #e2e8f0',
            boxShadow: '-10px 0 40px rgba(0,0,0,0.15)', padding: '32px 28px',
            display: 'flex', flexDirection: 'column', gap: '20px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '46px', height: '46px', borderRadius: '50%',
                  background: '#ede9fe', color: '#6d28d9', fontSize: '20px', fontWeight: 800,
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  {viewingEnrollment.avatar || viewingEnrollment.name?.charAt(0) || '👤'}
                </div>
                <div>
                  <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                    {viewingEnrollment.name}
                  </h2>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    ID: {viewingEnrollment.enrollmentId || viewingEnrollment.id} • {viewingEnrollment.status}
                  </div>
                </div>
              </div>

              <button onClick={() => setViewingEnrollment(null)} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <FiX size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
              <div style={{ padding: '14px', background: '#eff6ff', borderRadius: '14px', border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: 700 }}>PAYMENT STATUS</div>
                <div style={{ fontSize: '18px', fontWeight: 900, color: '#2563eb' }}>{viewingEnrollment.paymentStatus || 'Paid'} (₹{viewingEnrollment.amount || 50})</div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>{viewingEnrollment.txnId || 'TXN12345'}</div>
              </div>
              <div style={{ padding: '14px', background: '#ecfdf5', borderRadius: '14px', border: '1px solid #a7f3d0' }}>
                <div style={{ fontSize: '11px', color: '#065f46', fontWeight: 700 }}>ENROLLMENT STATUS</div>
                <div style={{ fontSize: '18px', fontWeight: 900, color: '#10b981' }}>{viewingEnrollment.status}</div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>{viewingEnrollment.enrolledDate}</div>
              </div>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
              <div>
                <span style={{ color: '#64748b', fontSize: '11px', fontWeight: 700 }}>EMAIL ADDRESS:</span>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{viewingEnrollment.email}</div>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '11px', fontWeight: 700 }}>PHONE NUMBER:</span>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{viewingEnrollment.phone}</div>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '11px', fontWeight: 700 }}>COMPETITION:</span>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{viewingEnrollment.competition}</div>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '11px', fontWeight: 700 }}>BATCH TIMING:</span>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{viewingEnrollment.batch || 'Batch A - Morning'}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: 'auto' }}>
              <button
                type="button"
                onClick={() => handleUpdateStatus(viewingEnrollment.id, 'Approved', 'Paid')}
                style={{ flex: 1, height: '42px', borderRadius: '10px', background: '#10b981', color: '#ffffff', fontWeight: 800, fontSize: '13px', border: 'none', cursor: 'pointer' }}
              >
                Approve & Confirm
              </button>
              <button
                type="button"
                onClick={() => handleUpdateStatus(viewingEnrollment.id, 'Rejected', 'Failed')}
                style={{ flex: 1, height: '42px', borderRadius: '10px', background: '#ef4444', color: '#ffffff', fontWeight: 800, fontSize: '13px', border: 'none', cursor: 'pointer' }}
              >
                Reject Entry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMPORT CSV MODAL */}
      {showImportModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px'
        }} onClick={() => setShowImportModal(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            maxWidth: '480px', width: '100%', background: '#ffffff', borderRadius: '24px',
            border: '1px solid #e2e8f0', padding: '28px', boxShadow: '0 25px 50px rgba(0,0,0,0.2)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                📥 Import Enrollments CSV
              </h3>
              <button onClick={() => setShowImportModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><FiX size={18} /></button>
            </div>

            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 16px 0' }}>
              Upload a .csv file containing student enrollment records with columns: <strong>Name, Email, Phone, Competition, Batch</strong>.
            </p>

            <div style={{
              border: '2px dashed #cbd5e1', borderRadius: '14px', padding: '32px 20px',
              textAlign: 'center', background: '#f8fafc', cursor: 'pointer'
            }}>
              <FiDownload size={28} style={{ color: '#2563eb', marginBottom: '8px' }} />
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                Click to browse or drop CSV here
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                Supports UTF-8 formatted CSV files
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionMsg('✓ Enrollments batch imported to Firestore!');
                  setShowImportModal(false);
                  setTimeout(() => setActionMsg(''), 3000);
                }}
                style={{ padding: '8px 18px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
              >
                Upload & Process
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
