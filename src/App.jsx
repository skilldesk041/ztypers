import { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './lib/firebase';
import { useAuth } from './context/AuthContext';
import { useSuperAdmin } from './context/SuperAdminContext';
import Navbar from './components/Navbar';
import ScrollToTop from './components/ScrollToTop';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Compete from './pages/Compete';
import Leaderboard from './pages/Leaderboard';
import Profile from './pages/Profile';
import Compare from './pages/Compare';
import Results from './pages/Results';
import Practice from './pages/Practice';
import Playground from './pages/Playground';
import LiveViewer from './pages/LiveViewer';
import LiveDashboard from './pages/LiveDashboard';
import Winners from './pages/Winners';
import About from './pages/About';
import Enroll from './pages/Enroll';
import UpcomingEvents from './pages/UpcomingEvents';
import PaymentPage from './pages/PaymentPage';
import AdminDashboard from './pages/admin/Dashboard';
import AdminCreate from './pages/admin/CreateCompetition';
import AdminManage from './pages/admin/ManageCompetition';
import AdminPerformance from './pages/admin/Performance';
import AdminDisputes from './pages/admin/Disputes';
import StudentManager from './pages/admin/StudentManager';
import PlaygroundControl from './pages/admin/PlaygroundControl';
import BatchManager from './pages/admin/BatchManager';
import EnrollmentManager from './pages/admin/EnrollmentManager';
import BatchHistory from './pages/admin/BatchHistory';
import SessionHistory from './pages/admin/SessionHistory';
import Analytics from './pages/admin/Analytics';
import AdminProfile from './pages/admin/AdminProfile';
import EventManager from './pages/admin/EventManager';
import EventAnalytics from './pages/admin/EventAnalytics';
import SuperAdminLogin from './pages/admin/SuperAdminLogin';
import SuperAdminDashboard from './pages/admin/SuperAdminDashboard';
import { StudentAuthProvider } from './context/StudentAuthContext';
import StudentDashboard from './pages/student/StudentDashboard';
import PracticeHistory from './pages/student/PracticeHistory';
import CompetitionHistory from './pages/student/CompetitionHistory';
import StudentAnalytics from './pages/student/StudentAnalytics';
import StudentAchievements from './pages/student/StudentAchievements';
import StudentProfile from './pages/student/StudentProfile';
import PrizeCalculator from './pages/admin/PrizeCalculator';
import AuditLogs from './pages/admin/AuditLogs';
import CompetitionReports from './pages/admin/CompetitionReports';
import FinanceManager from './pages/admin/FinanceManager';
import WinnerManager from './pages/admin/WinnerManager';
import CompetitionDetail from './pages/admin/CompetitionDetail';
import PublicCertificateVerification from './pages/PublicCertificateVerification';

function AdminRoute({ children }) {
  const { user, isAdmin, loading } = useAuth();
  if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '100px' }}><div className="timer">Loading...</div></div>;
  if (!user || !isAdmin()) return <Navigate to="/login" />;
  return children;
}

function SuperAdminRoute({ children }) {
  const { isSuperAdmin, loading } = useSuperAdmin();
  if (loading) return <div className="page-container" style={{ textAlign: 'center', paddingTop: '100px' }}><div className="timer">Loading...</div></div>;
  if (!isSuperAdmin) return <Navigate to="/SU" />;
  return children;
}

export default function App() {
  const { user, isAdmin } = useAuth();
  const { isSuperAdmin } = useSuperAdmin();
  const [maintenance, setMaintenance] = useState({ enabled: false, message: '' });

  // Listen for maintenance mode in real-time
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'appConfig', 'maintenance'), snap => {
      if (snap.exists()) {
        setMaintenance(snap.data());
      }
    }, (err) => {
      // Gracefully ignore or log maintenance error
    });
    return () => unsub();
  }, []);

  // Show maintenance page for non-superadmin users
  if (maintenance.enabled && (!user || !isAdmin()) && !isSuperAdmin) {
    return <MaintenancePage message={maintenance.message} />;
  }

  return (
    <StudentAuthProvider>
      <ScrollToTop />
      <Navbar />
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/practice" element={<Practice />} />
        <Route path="/playground" element={<Playground />} />
        <Route path="/live" element={<LiveViewer />} />
        <Route path="/live/:compId" element={<LiveViewer />} />
        <Route path="/live/dashboard" element={<LiveDashboard />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/leaderboard/:compId" element={<Leaderboard />} />
        <Route path="/results/:compId" element={<Results />} />
        <Route path="/competition/:compId/results" element={<Results />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/winners" element={<Winners />} />
        <Route path="/verify/:certificateId" element={<PublicCertificateVerification />} />
        <Route path="/about" element={<About />} />
        <Route path="/enroll" element={<Enroll />} />
        <Route path="/events" element={<UpcomingEvents />} />
        <Route path="/payment/:eventId" element={<PaymentPage />} />

        {/* Student Portal Routes */}
        <Route path="/student/dashboard" element={<StudentDashboard />} />
        <Route path="/student/practice-history" element={<PracticeHistory />} />
        <Route path="/student/competition-history" element={<CompetitionHistory />} />
        <Route path="/student/analytics" element={<StudentAnalytics />} />
        <Route path="/student/achievements" element={<StudentAchievements />} />
        <Route path="/student/profile" element={<StudentProfile />} />

        {/* Admin auth */}
        <Route path="/login" element={user && isAdmin() ? <Navigate to="/admin" /> : <Login />} />
        <Route path="/register" element={user && isAdmin() ? <Navigate to="/admin" /> : <Register />} />

        {/* Protected routes */}
        <Route path="/compete/:compId" element={<Compete />} />
        <Route path="/profile" element={user ? <Profile /> : <Navigate to="/login" />} />

        {/* Admin Routes */}
        <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
        <Route path="/admin/create" element={<AdminRoute><AdminCreate /></AdminRoute>} />
        <Route path="/admin/manage/:compId" element={<AdminRoute><AdminManage /></AdminRoute>} />
        <Route path="/admin/competition/:compId" element={<AdminRoute><CompetitionDetail /></AdminRoute>} />
        <Route path="/admin/performance/:compId" element={<AdminRoute><AdminPerformance /></AdminRoute>} />
        <Route path="/admin/disputes/:compId" element={<AdminRoute><AdminDisputes /></AdminRoute>} />
        <Route path="/admin/students" element={<AdminRoute><StudentManager /></AdminRoute>} />
        <Route path="/admin/playground" element={<AdminRoute><PlaygroundControl /></AdminRoute>} />
        <Route path="/admin/batches" element={<AdminRoute><BatchManager /></AdminRoute>} />
        <Route path="/admin/enrollments" element={<AdminRoute><EnrollmentManager /></AdminRoute>} />
        <Route path="/admin/batch-history" element={<AdminRoute><BatchHistory /></AdminRoute>} />
        <Route path="/admin/session-history" element={<AdminRoute><SessionHistory /></AdminRoute>} />
        <Route path="/admin/analytics" element={<AdminRoute><Analytics /></AdminRoute>} />
        <Route path="/admin/profile" element={<AdminRoute><AdminProfile /></AdminRoute>} />
        <Route path="/admin/events" element={<AdminRoute><EventManager /></AdminRoute>} />
        <Route path="/admin/event-analytics/:eventId" element={<AdminRoute><EventAnalytics /></AdminRoute>} />
        <Route path="/admin/prize-calculator" element={<AdminRoute><PrizeCalculator /></AdminRoute>} />
        <Route path="/admin/prize-calculator/:compId" element={<AdminRoute><PrizeCalculator /></AdminRoute>} />
        <Route path="/admin/winners" element={<AdminRoute><WinnerManager /></AdminRoute>} />
        <Route path="/admin/audit-logs" element={<AdminRoute><AuditLogs /></AdminRoute>} />
        <Route path="/admin/competition-reports" element={<AdminRoute><CompetitionReports /></AdminRoute>} />
        <Route path="/admin/finance" element={<AdminRoute><FinanceManager /></AdminRoute>} />

        {/* Super Admin (Supabase Auth) */}
        <Route path="/SU" element={<SuperAdminLogin />} />
        <Route path="/SU/dashboard" element={<SuperAdminRoute><SuperAdminDashboard /></SuperAdminRoute>} />
      </Routes>
    </StudentAuthProvider>
  );
}
