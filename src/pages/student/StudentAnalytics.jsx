import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useStudentAuth } from '../../context/StudentAuthContext';
import StudentPortalLayout from '../../components/StudentPortalLayout';
import { Line, Bar } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Title,
    Tooltip,
    Legend,
    Filler
} from 'chart.js';
import { FiTrendingUp, FiTarget, FiZap, FiActivity } from 'react-icons/fi';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

export default function StudentAnalytics() {
    const { student, isStudentAuthenticated, loading } = useStudentAuth();
    const [sessions, setSessions] = useState([]);
    const [dataLoading, setDataLoading] = useState(true);

    useEffect(() => {
        if (!student?.id) return;

        const loadAnalytics = async () => {
            try {
                const q = query(
                    collection(db, 'session_logs'),
                    where('studentId', '==', student.id),
                    limit(50)
                );
                const snap = await getDocs(q);
                const logs = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (a.completedAt || a.createdAt || a.loginAt || '').localeCompare(b.completedAt || b.createdAt || b.loginAt || ''));
                setSessions(logs);
            } catch (err) {
                console.error('Error fetching analytics logs:', err);
            } finally {
                setDataLoading(false);
            }
        };

        loadAnalytics();
    }, [student?.id]);

    if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>Loading...</div>;
    if (!isStudentAuthenticated) return <Navigate to="/playground" replace />;

    const labels = sessions.map((s, i) => `#${i + 1}`);

    const wpmData = {
        labels,
        datasets: [
            {
                label: 'Speed (WPM)',
                data: sessions.map(s => s.wpm || 0),
                borderColor: '#00d4ff',
                backgroundColor: 'rgba(0, 212, 255, 0.1)',
                fill: true,
                tension: 0.3,
                pointRadius: 4,
            },
        ],
    };

    const accuracyData = {
        labels,
        datasets: [
            {
                label: 'Accuracy (%)',
                data: sessions.map(s => s.accuracy || 100),
                borderColor: '#10b981',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                fill: true,
                tension: 0.3,
                pointRadius: 4,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                labels: { color: '#94a3b8', font: { size: 12 } },
            },
        },
        scales: {
            x: {
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: '#64748b' },
            },
            y: {
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: '#64748b' },
            },
        },
    };

    return (
        <StudentPortalLayout>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '20px' }}>
                {/* WPM Trend Chart */}
                <div className="glass-card" style={{ padding: '20px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiZap style={{ color: 'var(--accent-primary)' }} /> Speed Trend (WPM Progression)
                    </h3>
                    <div style={{ height: '220px' }}>
                        {sessions.length > 0 ? (
                            <Line data={wpmData} options={chartOptions} />
                        ) : (
                            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                                Not enough practice sessions yet.
                            </div>
                        )}
                    </div>
                </div>

                {/* Accuracy Trend Chart */}
                <div className="glass-card" style={{ padding: '20px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiTarget style={{ color: 'var(--accent-success)' }} /> Accuracy Consistency (%)
                    </h3>
                    <div style={{ height: '220px' }}>
                        {sessions.length > 0 ? (
                            <Line data={accuracyData} options={chartOptions} />
                        ) : (
                            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                                Not enough practice sessions yet.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </StudentPortalLayout>
    );
}
