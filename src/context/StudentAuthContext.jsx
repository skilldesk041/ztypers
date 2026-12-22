import { createContext, useContext, useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

const SESSION_KEY = 'ztypers_student_session';
const SESSION_DURATION = 60 * 60 * 1000; // 1 hour

const StudentAuthContext = createContext(null);

export function StudentAuthProvider({ children }) {
    const [student, setStudent] = useState(null);
    const [deviceToken, setDeviceToken] = useState(null);
    const [loading, setLoading] = useState(true);

    // Load and validate student session from localStorage
    useEffect(() => {
        const checkSession = () => {
            const saved = localStorage.getItem(SESSION_KEY);
            if (saved) {
                try {
                    const parsed = JSON.parse(saved);
                    const now = Date.now();
                    const age = now - (parsed.loginTime || 0);

                    if (age < SESSION_DURATION && parsed.student) {
                        setStudent(parsed.student);
                        setDeviceToken(parsed.deviceToken || null);
                    } else {
                        localStorage.removeItem(SESSION_KEY);
                        setStudent(null);
                        setDeviceToken(null);
                    }
                } catch {
                    localStorage.removeItem(SESSION_KEY);
                    setStudent(null);
                    setDeviceToken(null);
                }
            }
            setLoading(false);
        };

        checkSession();
        window.addEventListener('storage', checkSession);
        return () => window.removeEventListener('storage', checkSession);
    }, []);

    // Listen for remote session invalidation
    useEffect(() => {
        if (!student?.id || !deviceToken) return;

        const unsub = onSnapshot(doc(db, 'student_sessions', student.id), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                if (data.deviceToken && data.deviceToken !== deviceToken) {
                    // Session superseded by another device
                    studentLogout();
                }
            }
        });

        return () => unsub();
    }, [student?.id, deviceToken]);

    const saveSession = (studentData, token) => {
        const payload = {
            student: studentData,
            deviceToken: token,
            loginTime: Date.now(),
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
        setStudent(studentData);
        setDeviceToken(token);
    };

    const studentLogout = () => {
        localStorage.removeItem(SESSION_KEY);
        setStudent(null);
        setDeviceToken(null);
    };

    return (
        <StudentAuthContext.Provider value={{
            student,
            deviceToken,
            loading,
            isStudentAuthenticated: !!student,
            saveSession,
            studentLogout,
        }}>
            {children}
        </StudentAuthContext.Provider>
    );
}

export function useStudentAuth() {
    const ctx = useContext(StudentAuthContext);
    if (!ctx) {
        throw new Error('useStudentAuth must be used within a StudentAuthProvider');
    }
    return ctx;
}
