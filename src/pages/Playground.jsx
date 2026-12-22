import { useState, useEffect, useRef, useCallback } from 'react';
import { doc, setDoc, onSnapshot, collection, getDoc, addDoc, updateDoc, deleteDoc, arrayUnion, query, where, getDocs, deleteField } from 'firebase/firestore';
import { signInWithCustomToken, signOut } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { db, auth, functions } from '../lib/firebase';
import { hashPasswordWeb, verifyPasswordWeb } from '../lib/crypto';
import { calculateWPM, calculateAccuracy, calculateFinalScore, formatTime } from '../lib/ranking';
import { calculateAuthoritativeTimer } from '../lib/serverTimer';
import { RealtimeTelemetryBroadcaster } from '../lib/realtimeManager';
import { AntiCheatTracker } from '../lib/antiCheatEngine';
import { blockCopyPaste } from '../lib/antiCheat';
import { FiZap, FiTarget, FiClock, FiHash, FiDelete, FiAward, FiLogIn, FiRadio, FiLogOut, FiShield, FiWifiOff } from 'react-icons/fi';
import AccountDisabled from './AccountDisabled';
import { checkNewBadges, getBadge } from '../lib/achievements';

const SESSION_DURATION = 60 * 60 * 1000; // 1 hour in ms
const SESSION_KEY = 'ztypers_student_session';

// ---------- Utility: get user's approximate location (with fast 1.5s timeout) ----------
async function getLocation() {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1500);
        const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
        clearTimeout(timeoutId);
        const data = await res.json();
        return `${data.city || '?'}, ${data.region || '?'}, ${data.country_name || '?'} (${data.ip || '?'})`;
    } catch {
        return 'Unknown Location';
    }
}

export default function Playground() {
    const typingRef = useRef(null);
    const currentCharRef = useRef(null);
    const broadcasterRef = useRef(null);
    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

    // Network status listener
    useEffect(() => {
        const handleOn = () => setIsOnline(true);
        const handleOff = () => setIsOnline(false);
        window.addEventListener('online', handleOn);
        window.addEventListener('offline', handleOff);
        return () => {
            window.removeEventListener('online', handleOn);
            window.removeEventListener('offline', handleOff);
        };
    }, []);

    // Student login
    const [studentId, setStudentId] = useState('');
    const [password, setPassword] = useState('');
    const [student, setStudent] = useState(null);
    const [deviceToken, setDeviceToken] = useState(null);
    const [loginError, setLoginError] = useState('');
    const [loggingIn, setLoggingIn] = useState(false);
    const [loginTime, setLoginTime] = useState(null);
    const [sessionTimeLeft, setSessionTimeLeft] = useState(SESSION_DURATION);
    const [disabledStudent, setDisabledStudent] = useState(null);
    const [newBadges, setNewBadges] = useState([]);
    const [forceLoginPrompt, setForceLoginPrompt] = useState(false);

    // Admin settings (from Firestore)
    const [settings, setSettings] = useState(null);

    // Typing state
    const [charIndex, setCharIndex] = useState(0);
    const [charStates, setCharStates] = useState([]);
    const [startTime, setStartTime] = useState(null);
    const [studentStartTime, setStudentStartTime] = useState(null);
    const [timeLeft, setTimeLeft] = useState(0);
    const [countdown, setCountdown] = useState(null);
    const [typingActive, setTypingActive] = useState(false);
    const [finished, setFinished] = useState(false);

    // Stats
    const [wpm, setWpm] = useState(0);
    const [accuracy, setAccuracy] = useState(100);
    const [correctChars, setCorrectChars] = useState(0);
    const [totalTyped, setTotalTyped] = useState(0);
    const [correctWords, setCorrectWords] = useState(0);
    const [mistakes, setMistakes] = useState(0);
    const [backspaceCount, setBackspaceCount] = useState(0);
    const [score, setScore] = useState(0);

    // Live rankings
    const [participants, setParticipants] = useState([]);

    // Initialize telemetry broadcaster for student (500ms real-time sync for live spectator arena)
    useEffect(() => {
        if (!student?.id) return;
        broadcasterRef.current = new RealtimeTelemetryBroadcaster(student.id, 500);
        return () => broadcasterRef.current?.destroy();
    }, [student?.id]);

    // ---------- Restore session from localStorage on mount ----------
    useEffect(() => {
        const saved = localStorage.getItem(SESSION_KEY);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                const elapsed = Date.now() - parsed.loginTime;
                if (elapsed < SESSION_DURATION && parsed.deviceToken && parsed.student?.id) {
                    // Verify session is still active in Firestore
                    getDoc(doc(db, 'student_sessions', parsed.student.id)).then(snap => {
                        if (snap.exists() && snap.data().deviceToken === parsed.deviceToken) {
                            setStudent(parsed.student);
                            setDeviceToken(parsed.deviceToken);
                            setLoginTime(parsed.loginTime);
                            setSessionTimeLeft(SESSION_DURATION - elapsed);
                        } else {
                            localStorage.removeItem(SESSION_KEY);
                        }
                    }).catch(() => {
                        setStudent(parsed.student);
                        setDeviceToken(parsed.deviceToken);
                        setLoginTime(parsed.loginTime);
                        setSessionTimeLeft(SESSION_DURATION - elapsed);
                    });
                } else {
                    localStorage.removeItem(SESSION_KEY);
                }
            } catch {
                localStorage.removeItem(SESSION_KEY);
            }
        }
    }, []);

    // ---------- Real-time Session Monitoring (Revocation & Single-Device Enforcement) ----------
    useEffect(() => {
        if (!student?.id || !deviceToken) return;

        const unsub = onSnapshot(doc(db, 'student_sessions', student.id), (snap) => {
            if (!snap.exists()) {
                // Session was revoked or deleted by admin
                alert('Your session has expired or was revoked. Please log in again.');
                handleLogout(false);
            } else {
                const ses = snap.data();
                if (ses.deviceToken && ses.deviceToken !== deviceToken) {
                    // Another device logged in
                    alert('⚠️ Your account was logged in from another device. You have been disconnected.');
                    handleLogout(false);
                }
            }
        });

        return () => unsub();
    }, [student?.id, deviceToken]);

    // ---------- SESSION TIMER (1 Hour) ----------
    useEffect(() => {
        if (!loginTime || !student) return;
        const interval = setInterval(() => {
            const elapsed = Date.now() - loginTime;
            const remaining = Math.max(0, SESSION_DURATION - elapsed);
            setSessionTimeLeft(remaining);
            if (remaining <= 0) {
                // Auto logout
                handleLogout(true);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [loginTime, student]);

    const formatSessionTime = (ms) => {
        const totalSec = Math.floor(ms / 1000);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    // Detect browser & device from userAgent
    const getDeviceInfo = () => {
        const ua = navigator.userAgent || '';
        const isMobile = /android|iphone|ipad|ipod|blackberry|windows phone/i.test(ua);
        let browser = 'Other';
        if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = 'Chrome';
        else if (/Firefox/i.test(ua)) browser = 'Firefox';
        else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
        else if (/Edg/i.test(ua)) browser = 'Edge';
        let os = 'Other';
        if (/Windows/i.test(ua)) os = 'Windows';
        else if (/Mac/i.test(ua)) os = 'Mac';
        else if (/Android/i.test(ua)) os = 'Android';
        else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
        else if (/Linux/i.test(ua)) os = 'Linux';
        return { userAgent: ua, device: isMobile ? 'Mobile' : 'Desktop', browser, os, platform: navigator.platform || '' };
    };

    // Secure Login (Server-Side Cloud Function with Client Cryptographic Salted-Hash Fallback)
    const handleLogin = async (forceOverride = false) => {
        setLoginError('');
        setLoggingIn(true);
        setForceLoginPrompt(false);
        try {
            const trimmedId = studentId.trim().toUpperCase();
            const trimmedPassword = password.trim();

            if (!trimmedId || !trimmedPassword) {
                setLoginError('Please enter both Student ID and Password.');
                setLoggingIn(false);
                return;
            }

            const devInfo = getDeviceInfo();
            const locationPromise = getLocation();

            // ── Primary Path: Secure Cloud Function authentication ──
            let loginSuccessful = false;
            try {
                const location = await Promise.race([
                    locationPromise,
                    new Promise(resolve => setTimeout(() => resolve('Unknown Location'), 1200))
                ]);
                const loginFn = httpsCallable(functions, 'studentLogin');
                const res = await loginFn({
                    studentId: trimmedId,
                    password: trimmedPassword,
                    forceOverride,
                    deviceInfo: devInfo,
                    location,
                });

                if (res.data?.success) {
                    const { customToken, student: studentData, deviceToken: devTok, loginTime: lTime } = res.data;
                    if (customToken) {
                        await signInWithCustomToken(auth, customToken).catch(() => {});
                    }
                    setStudent(studentData);
                    setDeviceToken(devTok);
                    setLoginTime(lTime);
                    setSessionTimeLeft(SESSION_DURATION);
                    localStorage.setItem(SESSION_KEY, JSON.stringify({ student: studentData, loginTime: lTime, deviceToken: devTok }));
                    loginSuccessful = true;
                } else if (res.data?.duplicateDevice) {
                    setForceLoginPrompt(true);
                    setLoggingIn(false);
                    return;
                } else if (res.data?.status === 'disabled' && res.data.disabledStudent) {
                    setDisabledStudent(res.data.disabledStudent);
                    setLoggingIn(false);
                    return;
                }
            } catch (fnErr) {
                console.warn('Server function login fallback to client-side crypto:', fnErr);
            }

            // ── Fallback Path: Client-Side Salted Hash Verification & Auto-Migration ──
            if (!loginSuccessful) {
                let studentDoc = null;
                let studentDocId = null;

                const directDoc = await getDoc(doc(db, 'students', trimmedId));
                if (directDoc.exists()) {
                    studentDoc = directDoc.data();
                    studentDocId = directDoc.id;
                } else {
                    const q = query(collection(db, 'students'), where('studentId', '==', trimmedId));
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                        studentDoc = snap.docs[0].data();
                        studentDocId = snap.docs[0].id;
                    }
                }

                if (!studentDoc) {
                    setLoginError('Student ID not found. Ask your admin for correct credentials.');
                    setLoggingIn(false);
                    return;
                }

                // Status check
                const status = studentDoc.status || 'active';
                if (status === 'disabled' || status === 'suspended') {
                    if (studentDoc.disableUntil && new Date(studentDoc.disableUntil) <= new Date()) {
                        await updateDoc(doc(db, 'students', studentDocId), { status: 'active', disableNote: '', disabledAt: null, disableUntil: null }).catch(() => {});
                    } else {
                        setDisabledStudent({
                            disableNote: studentDoc.disableNote || 'Your account is disabled.',
                            disabledAt: studentDoc.disabledAt || null,
                            disableUntil: studentDoc.disableUntil || null,
                            status,
                        });
                        setLoggingIn(false);
                        return;
                    }
                }

                // Password Verification (Salted Hash or Plaintext Auto-Migration)
                let pwdOk = false;
                if (studentDoc.passwordHash && studentDoc.passwordSalt) {
                    pwdOk = await verifyPasswordWeb(trimmedPassword, studentDoc.passwordHash, studentDoc.passwordSalt);
                } else if (studentDoc.password) {
                    if (studentDoc.password.trim() === trimmedPassword) {
                        pwdOk = true;
                        // Auto-migrate legacy plaintext password to salted hash
                        const { hash, salt } = await hashPasswordWeb(trimmedPassword);
                        await updateDoc(doc(db, 'students', studentDocId), {
                            passwordHash: hash,
                            passwordSalt: salt,
                            password: deleteField(),
                            migratedAt: new Date().toISOString(),
                        }).catch(() => {});
                    }
                }

                if (!pwdOk) {
                    setLoginError('Incorrect password.');
                    setLoggingIn(false);
                    return;
                }

                // Single device check
                const sessionRef = doc(db, 'student_sessions', studentDocId);
                const existingSession = await getDoc(sessionRef);
                if (existingSession.exists() && !forceOverride) {
                    const sesData = existingSession.data();
                    const sesAge = Date.now() - (sesData.loginAt || 0);
                    if (sesAge < SESSION_DURATION) {
                        setForceLoginPrompt(true);
                        setLoggingIn(false);
                        return;
                    }
                }

                const now = Date.now();
                const devTok = `${now}_${Math.random().toString(36).slice(2, 10)}`;

                await setDoc(sessionRef, {
                    studentId: studentDoc.studentId || studentDocId,
                    studentName: studentDoc.name,
                    instituteId: studentDoc.instituteId || '',
                    batch: studentDoc.batch || '',
                    deviceToken: devTok,
                    loginAt: now,
                    device: devInfo.device,
                    browser: devInfo.browser,
                    updatedAt: new Date().toISOString(),
                });

                const sanitizedStudent = {
                    id: studentDocId,
                    studentId: studentDoc.studentId || studentDocId,
                    name: studentDoc.name,
                    instituteId: studentDoc.instituteId || '',
                    batch: studentDoc.batch || '',
                    status: 'active',
                    role: 'student',
                };

                setStudent(sanitizedStudent);
                setDeviceToken(devTok);
                setLoginTime(now);
                setSessionTimeLeft(SESSION_DURATION);
                localStorage.setItem(SESSION_KEY, JSON.stringify({ student: sanitizedStudent, loginTime: now, deviceToken: devTok }));

                // Telemetry log
                try {
                    await addDoc(collection(db, 'session_logs'), {
                        studentId: sanitizedStudent.studentId,
                        studentName: sanitizedStudent.name,
                        instituteId: sanitizedStudent.instituteId || '',
                        loginAt: new Date().toISOString(),
                        location,
                        ...devInfo,
                        sessionDurationMs: SESSION_DURATION,
                    });
                } catch (e) {}
            }
        } catch (err) {
            console.error('Student login error:', err);
            setLoginError('Error: ' + (err.message || 'Something went wrong. Please try again.'));
        }
        setLoggingIn(false);
    };

    // Logout — clean up session
    const handleLogout = async (cleanDbSession = true) => {
        if (cleanDbSession && student?.id) {
            try {
                await deleteDoc(doc(db, 'student_sessions', student.id));
            } catch (e) { console.warn('Session cleanup failed:', e); }
        }
        try {
            await signOut(auth);
        } catch (e) {}
        setStudent(null);
        setDeviceToken(null);
        setLoginTime(null);
        setSessionTimeLeft(SESSION_DURATION);
        setStudentId('');
        setPassword('');
        localStorage.removeItem(SESSION_KEY);
        resetTypingState(settings);
    };

    // Listen to admin playground settings
    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'settings', 'playground'), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                setSettings(data);

                // Reset typing on new competition setup
                if (data.status === 'waiting') {
                    resetTypingState(data);
                }
            }
        });
        return () => unsub();
    }, []);

    // Handle admin status changes (countdown, active, ended), Late Join, and Browser Refresh recovery
    useEffect(() => {
        if (!settings || !student) return;

        if (settings.status === 'waiting') {
            setCountdown(null);
            setTypingActive(false);
            setFinished(false);
            resetTypingState(settings);
            return;
        }

        if (settings.status === 'countdown') {
            // Start countdown timer
            setFinished(false);
            setTypingActive(false);
            resetTypingState(settings);
            let counter = settings.countdownSeconds || 10;
            setCountdown(counter);
            const interval = setInterval(() => {
                counter -= 1;
                setCountdown(counter);
                if (counter <= 0) {
                    clearInterval(interval);
                    setCountdown(null);
                }
            }, 1000);
            return () => clearInterval(interval);
        }

        if (settings.status === 'active') {
            // Server-synchronized timing calculation
            const startedAtMs = settings.startedAt ? new Date(settings.startedAt).getTime() : Date.now();
            const elapsed = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
            const totalDuration = Number(settings.duration) || 60;
            const remaining = Math.max(0, totalDuration - elapsed);

            // Check student eligibility for targeted competitions
            const isEligible = !settings.selectedStudentIds ||
                settings.selectedStudentIds.length === 0 ||
                settings.selectedStudentIds.includes(student.id) ||
                settings.selectedStudentIds.includes(student.studentId);

            if (isEligible) {
                if (remaining > 0) {
                    setCountdown(null);
                    // If student refreshed or late-joined during active competition
                    if (!typingActive && !finished) {
                        const p = settings.paragraph || '';
                        if (charStates.length === 0 && p) {
                            setCharStates(p.split('').map(() => 'pending'));
                        }
                        setStartTime(startedAtMs);
                        setStudentStartTime(Date.now());
                        setTimeLeft(remaining);
                        setTypingActive(true);
                        setFinished(false);
                        setTimeout(() => typingRef.current?.focus(), 150);
                    }
                } else {
                    // Competition time has already expired
                    setTimeLeft(0);
                    setTypingActive(false);
                    setFinished(true);
                }
            } else {
                setTypingActive(false);
                setFinished(false);
            }
        }

        if (settings.status === 'ended') {
            setTypingActive(false);
            setFinished(true);
            setTimeLeft(0);
        }
    }, [settings?.status, settings?.startedAt, student]);

    // Synchronized Authoritative Server Timer
    useEffect(() => {
        if (!typingActive || !settings?.startedAt) return;

        const updateTimer = () => {
            const { timeLeft: rem, isExpired } = calculateAuthoritativeTimer(settings.startedAt, settings.duration);
            setTimeLeft(rem);
            if (isExpired) {
                setTypingActive(false);
                setFinished(true);
            }
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [typingActive, settings?.startedAt, settings?.duration]);

    const keystrokeLogRef = useRef([]);
    const wpmHistoryRef = useRef([]);
    const accuracyHistoryRef = useRef([]);
    const peakWpmRef = useRef(0);
    const broadcastCycleRef = useRef(0);

    // Live stats update & Adaptive Telemetry Broadcaster (500ms high-frequency stream)
    useEffect(() => {
        if (!typingActive || !student) return;
        broadcastCycleRef.current = 0;
        const interval = setInterval(() => {
            const sStart = studentStartTime || startTime || Date.now();
            const elapsed = Math.max(0.5, (Date.now() - sStart) / 1000);
            const liveWpm = totalTyped > 0 ? calculateWPM(correctChars, elapsed) : 0;
            const liveAcc = totalTyped > 0 ? calculateAccuracy(correctChars, totalTyped) : 100;
            const liveScore = calculateFinalScore(liveWpm, liveAcc);
            setWpm(liveWpm);
            setAccuracy(liveAcc);
            setScore(liveScore);

            // Record WPM velocity sample point
            const sec = Math.round(elapsed);
            if (!wpmHistoryRef.current.some(p => p.time === sec)) {
                wpmHistoryRef.current.push({ time: sec, wpm: liveWpm });
                if (wpmHistoryRef.current.length > 60) wpmHistoryRef.current.shift();
            }

            // Record Accuracy progression sample point
            if (!accuracyHistoryRef.current.some(p => p.time === sec)) {
                accuracyHistoryRef.current.push({ time: sec, accuracy: liveAcc });
                if (accuracyHistoryRef.current.length > 60) accuracyHistoryRef.current.shift();
            }

            // Track peak WPM
            if (liveWpm > peakWpmRef.current) peakWpmRef.current = liveWpm;

            const acReport = antiCheatTrackerRef.current?.getReport(keystrokeLogRef.current, liveWpm);

            // Performance: only send heavy charStates payload every 6th cycle (~3s) to avoid Firestore write lag on long paragraphs
            broadcastCycleRef.current += 1;
            const includeCharStates = broadcastCycleRef.current % 6 === 0;

            const payload = {
                name: student.name,
                studentId: student.id,
                instituteId: student.instituteId || '',
                wpm: liveWpm,
                accuracy: liveAcc,
                score: liveScore,
                mistakes,
                backspaceCount,
                totalTyped,
                correctChars,
                charIndex,
                wpmHistory: wpmHistoryRef.current,
                accuracyHistory: accuracyHistoryRef.current,
                peakWpm: peakWpmRef.current,
                progress: settings?.paragraph ? Math.min(100, Math.round((correctChars / settings.paragraph.length) * 100)) : 0,
                finished: false,
                antiCheatRiskScore: acReport?.antiCheatRiskScore || 0,
                antiCheatSeverity: acReport?.antiCheatSeverity || 'LOW',
                antiCheatFlags: acReport?.antiCheatFlags || [],
            };

            // Only attach charStates every ~3 seconds to avoid bloating Firestore writes
            if (includeCharStates) {
                payload.charStates = charStates || [];
            }

            // Adaptively throttled broadcast to Firestore
            broadcasterRef.current?.queue(payload);
        }, 500);
        return () => clearInterval(interval);
    }, [typingActive, studentStartTime, startTime, correctChars, totalTyped, mistakes, backspaceCount, charIndex, student, settings?.paragraph]);

    const antiCheatTrackerRef = useRef(null);

    // Final authoritative stats on finish
    useEffect(() => {
        if (!finished || !student) return;
        const sStart = studentStartTime || startTime || (Date.now() - 60000);
        const elapsed = Math.max(1, (Date.now() - sStart) / 1000);
        const localWpm = calculateWPM(correctChars, elapsed);
        const localAcc = calculateAccuracy(correctChars, totalTyped);
        const localScore = calculateFinalScore(localWpm, localAcc);
        setWpm(localWpm);
        setAccuracy(localAcc);
        setScore(localScore);

        const acReport = antiCheatTrackerRef.current?.getReport(keystrokeLogRef.current, localWpm);

        // Submit to Server-Authoritative Competition Engine with Anti-Cheat 2.0 Telemetry
        const submitResult = async () => {
            // 1. Write immediately so Live Arena and Leaderboard reflect finish state without delay
            try {
                await setDoc(doc(db, 'playground_participants', student.id), {
                    name: student.name,
                    studentId: student.id,
                    instituteId: student.instituteId || '',
                    wpm: localWpm,
                    accuracy: localAcc,
                    score: localScore,
                    mistakes,
                    backspaceCount,
                    totalTyped,
                    correctChars,
                    wpmHistory: wpmHistoryRef.current,
                    accuracyHistory: accuracyHistoryRef.current,
                    peakWpm: peakWpmRef.current,
                    progress: 100,
                    finished: true,
                    finishedAt: new Date().toISOString(),
                    antiCheatRiskScore: acReport?.antiCheatRiskScore || 0,
                    antiCheatSeverity: acReport?.antiCheatSeverity || 'LOW',
                    antiCheatFlags: acReport?.antiCheatFlags || [],
                }, { merge: true });
            } catch (writeErr) {
                console.warn('Direct participant update error:', writeErr);
            }

            // 2. Also save to session_logs for student historical record
            try {
                await addDoc(collection(db, 'session_logs'), {
                    studentId: student.id,
                    studentName: student.name,
                    type: 'competition',
                    wpm: localWpm,
                    accuracy: localAcc,
                    score: localScore,
                    mistakes,
                    backspaceCount,
                    totalTyped,
                    correctChars,
                    duration: Math.round(elapsed),
                    completedAt: new Date().toISOString(),
                    createdAt: new Date().toISOString(),
                });
            } catch (sErr) {
                console.warn('Session log save error:', sErr);
            }

            // 3. Server verification via Cloud Function if enabled
            if (import.meta.env.VITE_ENABLE_SERVER_SCORING === 'true') {
                try {
                    const submitFn = httpsCallable(functions, 'submitPlaygroundResult');
                    const res = await submitFn({
                        studentId: student.id,
                        deviceToken,
                        keystrokes: keystrokeLogRef.current,
                        clientFlags: acReport?.antiCheatFlags || [],
                        correctCharsClaim: correctChars,
                        totalTypedClaim: totalTyped,
                        mistakesClaim: mistakes,
                        backspaceCountClaim: backspaceCount,
                    });

                    if (res?.data?.verifiedResult) {
                        const v = res.data.verifiedResult;
                        setWpm(v.wpm);
                        setAccuracy(v.accuracy);
                        setScore(v.score);
                    }
                } catch (err) {
                    // Graceful fallback: local score is already saved directly to Firestore
                }
            }
        };

        submitResult();
    }, [finished]);

    // Listen to all participants (live rankings)
    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'playground_participants'), (snap) => {
            const parts = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.score || 0) - (a.score || 0))
                .map((p, i) => ({ ...p, rank: i + 1 }));
            setParticipants(parts);
        }, (err) => {
            console.warn('Playground participants snapshot error:', err.message);
        });
        return () => unsub();
    }, []);

    // Anti-cheat 2.0 Listeners
    useEffect(() => {
        if (!typingRef.current) return;
        antiCheatTrackerRef.current = new AntiCheatTracker();
        antiCheatTrackerRef.current.attachListeners(typingRef.current);
        return () => {
            antiCheatTrackerRef.current?.destroy();
        };
    }, [typingActive]);

    const resetTypingState = (s) => {
        const p = s?.paragraph || '';
        keystrokeLogRef.current = [];
        setCharIndex(0);
        setCharStates(p.split('').map(() => 'pending'));
        setStartTime(null);
        setStudentStartTime(null);
        setTimeLeft(s?.duration || 60);
        setWpm(0); setAccuracy(100); setCorrectChars(0); setTotalTyped(0);
        setCorrectWords(0); setMistakes(0); setBackspaceCount(0); setScore(0);
        setFinished(false);
        setTypingActive(false);
    };

    // Auto-scroll: keep the current character in view (lightweight, zero smooth jank)
    useEffect(() => {
        if (currentCharRef.current && typingRef.current && typingActive) {
            const container = typingRef.current;
            const target = currentCharRef.current;
            const containerRect = container.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();
            if (targetRect.bottom > containerRect.bottom - 30 || targetRect.top < containerRect.top + 30) {
                target.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
            }
        }
    }, [charIndex, typingActive]);

    const handleKeyDown = useCallback((e) => {
        // Data Lock: once finished, ignore ALL keystrokes
        if (finished) { e.preventDefault(); return; }
        if (!typingActive || !settings?.paragraph) return;
        const para = settings.paragraph;

        if (e.key === 'Tab') { e.preventDefault(); return; }

        const ts = Date.now();
        if (!studentStartTime) {
            setStudentStartTime(ts);
        }

        if (e.key === 'Backspace') {
            e.preventDefault();
            if (settings.backspaceEnabled === false) return;
            keystrokeLogRef.current.push({ key: 'Backspace', timestamp: ts });
            setBackspaceCount(prev => prev + 1);
            if (charIndex > 0) {
                const prevIdx = charIndex - 1;
                const prevCharState = charStates[prevIdx];
                if (prevCharState === 'correct') {
                    setCorrectChars(prev => Math.max(0, prev - 1));
                }
                setCharIndex(prevIdx);
                setCharStates(prev => { const n = [...prev]; n[prevIdx] = 'pending'; return n; });
            }
            return;
        }

        if (e.key.length !== 1) return;
        e.preventDefault();
        if (charIndex >= para.length) return;

        keystrokeLogRef.current.push({ key: e.key, timestamp: ts });

        const expected = para[charIndex];
        const isCorrect = e.key === expected;

        setCharStates(prev => { const n = [...prev]; n[charIndex] = isCorrect ? 'correct' : 'incorrect'; return n; });
        setTotalTyped(prev => prev + 1);
        if (isCorrect) setCorrectChars(prev => prev + 1);
        else setMistakes(prev => prev + 1);

        setCharIndex(prev => prev + 1);
        if (charIndex + 1 >= para.length) {
            setTypingActive(false);
            setFinished(true);
        }
    }, [typingActive, finished, charIndex, settings, charStates]);

    // ---------- DISABLED STUDENT SCREEN ----------
    if (disabledStudent) {
        return (
            <AccountDisabled
                note={disabledStudent.disableNote}
                onBack={() => setDisabledStudent(null)}
            />
        );
    }

    // ---------- LOGIN SCREEN ----------
    if (!student) {
        return (
            <div style={{ minHeight: 'calc(100vh - 64px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                <div className="glass-card fade-in" style={{ maxWidth: '420px', width: '100%', padding: '40px' }}>
                    <div style={{ textAlign: 'center', marginBottom: '24px' }}>
                        <span style={{ fontSize: '48px' }}>🎮</span>
                        <h1 style={{
                            fontFamily: 'var(--font-display)', fontSize: '28px', fontWeight: 800, marginTop: '12px',
                            background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'
                        }}>
                            Playground Login
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '14px' }}>
                            Enter your Student ID and Password to join
                        </p>
                    </div>

                    {loginError && (
                        <div style={{
                            padding: '12px', borderRadius: 'var(--radius-md)', marginBottom: '16px',
                            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
                            color: 'var(--accent-danger)', fontSize: '13px'
                        }}>
                            ⚠️ {loginError}
                        </div>
                    )}

                    <div className="form-group">
                        <label className="input-label">Student ID</label>
                        <input type="text" className="input" placeholder="e.g., ZT1234"
                            value={studentId} onChange={e => setStudentId(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleLogin()} />
                    </div>
                    <div className="form-group">
                        <label className="input-label">Password</label>
                        <input type="password" className="input" placeholder="••••••••"
                            value={password} onChange={e => setPassword(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleLogin()} />
                    </div>
                    <button onClick={() => handleLogin()} className="btn btn-primary" disabled={loggingIn || !studentId || !password}
                        style={{ width: '100%', padding: '14px' }}>
                        {loggingIn ? 'Logging in...' : <><FiLogIn /> Join Playground</>}
                    </button>

                    {/* Force Login Prompt */}
                    {forceLoginPrompt && (
                        <div style={{
                            marginTop: '16px', padding: '16px', borderRadius: 'var(--radius-md)',
                            background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
                        }}>
                            <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--accent-warning)', marginBottom: '8px' }}>
                                ⚠️ Already Logged In on Another Device
                            </div>
                            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                                This account is currently active on another device. Continuing will log you out from the other device.
                            </p>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button onClick={() => handleLogin(true)} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                                    Login Here (Logout Other)
                                </button>
                                <button onClick={() => setForceLoginPrompt(false)} className="btn btn-secondary btn-sm">
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ---------- MAIN PLAYGROUND ----------
    const timerClass = timeLeft <= 10 ? 'danger' : timeLeft <= 30 ? 'warning' : '';
    const para = settings?.paragraph || '';
    const myRank = participants.find(p => p.id === student.id)?.rank || '-';
    const sessionWarning = sessionTimeLeft < 5 * 60 * 1000; // 5 min warning

    return (
        <div className="page-container fade-in">
            {/* Welcome & Status Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                    <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '22px', fontWeight: 800 }}>
                        Welcome, {student.name}! 👋
                    </h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>ID: {student.id} • Rank: #{myRank}</p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {/* Session Countdown */}
                    <div style={{
                        padding: '8px 16px', borderRadius: 'var(--radius-full)', fontWeight: 700, fontSize: '13px',
                        background: sessionWarning ? 'rgba(239,68,68,0.1)' : 'rgba(0,212,255,0.1)',
                        color: sessionWarning ? 'var(--accent-danger)' : 'var(--accent-primary)',
                        border: `1px solid ${sessionWarning ? 'rgba(239,68,68,0.3)' : 'rgba(0,212,255,0.3)'}`,
                        display: 'flex', alignItems: 'center', gap: '6px',
                        animation: sessionWarning ? 'pulse 1s infinite' : 'none',
                    }}>
                        <FiClock size={14} />
                        Session: {formatSessionTime(sessionTimeLeft)}
                    </div>
                    <span style={{
                        padding: '6px 14px', borderRadius: 'var(--radius-full)', fontWeight: 700, fontSize: '12px',
                        background: typingActive ? 'rgba(5,150,105,0.1)' : countdown ? 'rgba(245,158,11,0.1)' : 'rgba(107,114,128,0.1)',
                        color: typingActive ? 'var(--accent-success)' : countdown ? 'var(--accent-warning)' : 'var(--text-muted)',
                        border: `1px solid ${typingActive ? 'rgba(5,150,105,0.3)' : countdown ? 'rgba(245,158,11,0.3)' : 'rgba(107,114,128,0.3)'}`,
                    }}>
                        {typingActive ? '🟢 LIVE' : countdown ? '🟡 GET READY' : finished ? '🏁 FINISHED' : '⏳ WAITING FOR ADMIN'}
                    </span>
                    <button onClick={handleLogout} className="btn btn-sm btn-danger" title="Logout"
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <FiLogOut size={14} /> Logout
                    </button>
                </div>
            </div>

            {/* Countdown Overlay */}
            {countdown && countdown > 0 && (
                <div style={{
                    textAlign: 'center', padding: '60px', marginBottom: '24px',
                    background: 'var(--accent-gradient-light)', borderRadius: 'var(--radius-xl)',
                    border: '2px solid rgba(37,99,235,0.2)',
                }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '16px' }}>
                        Competition starts in
                    </div>
                    <div style={{
                        fontFamily: 'var(--font-display)', fontSize: '96px', fontWeight: 900,
                        background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                        animation: 'countUp 0.3s ease',
                    }}>
                        {countdown}
                    </div>
                    <div style={{ fontSize: '14px', color: 'var(--text-muted)', marginTop: '16px' }}>
                        Get ready to type! 🔥
                    </div>
                </div>
            )}

            {/* Waiting Screen */}
            {!typingActive && !countdown && !finished && settings?.status !== 'active' && (
                <div className="glass-card" style={{ textAlign: 'center', padding: '60px' }}>
                    <div style={{ fontSize: '56px', marginBottom: '16px' }}>⏳</div>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, marginBottom: '8px' }}>
                        Waiting for Admin to Start...
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                        The competition will begin when your admin clicks Start. Stay on this page!
                    </p>
                    <div className="live-pulse" style={{ width: '12px', height: '12px', margin: '16px auto 0' }} />
                </div>
            )}

            {/* Timer & Stats */}
            {(typingActive || finished) && (
                <>
                    <div className={`timer ${timerClass}`} style={{ marginBottom: '16px', fontSize: '42px' }}>
                        {finished ? '00:00' : formatTime(timeLeft)}
                    </div>

                    <div className="live-stats" style={{ marginBottom: '16px', justifyContent: 'center' }}>
                        <div className="live-stat-item">
                            <div className="live-stat-value" style={{ color: 'var(--accent-primary)' }}>{wpm}</div>
                            <div className="live-stat-label"><FiZap size={10} /> WPM</div>
                        </div>
                        <div className="live-stat-item">
                            <div className="live-stat-value" style={{ color: accuracy >= 90 ? 'var(--accent-success)' : 'var(--accent-warning)' }}>{accuracy}%</div>
                            <div className="live-stat-label"><FiTarget size={10} /> Accuracy</div>
                        </div>
                        <div className="live-stat-item">
                            <div className="live-stat-value" style={{ color: 'var(--rank-gold)' }}>{score}</div>
                            <div className="live-stat-label"><FiAward size={10} /> Score</div>
                        </div>
                        <div className="live-stat-item">
                            <div className="live-stat-value" style={{ color: 'var(--accent-danger)' }}>{mistakes}</div>
                            <div className="live-stat-label"><FiHash size={10} /> Errors</div>
                        </div>
                        <div className="live-stat-item">
                            <div className="live-stat-value">{backspaceCount}</div>
                            <div className="live-stat-label"><FiDelete size={10} /> Backsp</div>
                        </div>
                    </div>

                    {/* High-Performance Windowed Typing Area */}
                    <div ref={typingRef} className="typing-area" tabIndex={0}
                        onKeyDown={handleKeyDown}
                        onClick={() => typingActive && typingRef.current?.focus()}
                        style={{ marginBottom: '24px' }}>
                        {(() => {
                            if (para.length <= 400) {
                                return para.split('').map((char, i) => (
                                    <span key={i} ref={i === charIndex ? currentCharRef : null}
                                        className={`char ${charStates[i] || 'pending'} ${i === charIndex && typingActive ? 'current' : ''}`}>
                                        {char}
                                    </span>
                                ));
                            }

                            const windowStart = Math.max(0, charIndex - 80);
                            const windowEnd = Math.min(para.length, charIndex + 220);

                            return (
                                <>
                                    {/* Past Completed Chunk */}
                                    {windowStart > 0 && (
                                        <span className="char-history-past">
                                            {para.slice(0, windowStart).split('').map((c, idx) => (
                                                <span key={idx} className={`char ${charStates[idx] || 'correct'}`}>
                                                    {c}
                                                </span>
                                            ))}
                                        </span>
                                    )}

                                    {/* Active Sliding Window */}
                                    {para.slice(windowStart, windowEnd).split('').map((char, relIdx) => {
                                        const absIdx = windowStart + relIdx;
                                        return (
                                            <span key={absIdx} ref={absIdx === charIndex ? currentCharRef : null}
                                                className={`char ${charStates[absIdx] || 'pending'} ${absIdx === charIndex && typingActive ? 'current' : ''}`}>
                                                {char}
                                            </span>
                                        );
                                    })}

                                    {/* Future Pending Chunk */}
                                    {windowEnd < para.length && (
                                        <span className="char pending" style={{ opacity: 0.7 }}>
                                            {para.slice(windowEnd)}
                                        </span>
                                    )}
                                </>
                            );
                        })()}
                    </div>
                </>
            )}

            {/* Winner Celebration */}
            {finished && (() => {
                const isWinner = myRank === 1;
                const prize = settings?.prize || 0;
                return (
                    <div className="glass-card" style={{
                        textAlign: 'center', padding: '40px', marginBottom: '24px',
                        border: isWinner ? '2px solid var(--rank-gold)' : '1px solid var(--bg-glass-border)',
                        background: isWinner ? 'linear-gradient(135deg, rgba(251,191,36,0.08), rgba(217,119,6,0.05))' : undefined,
                        position: 'relative', overflow: 'hidden',
                    }}>
                        {/* Confetti background for winner */}
                        {isWinner && (
                            <div style={{
                                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', opacity: 0.5,
                                background: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(251,191,36,0.05) 10px, rgba(251,191,36,0.05) 20px)',
                            }} />
                        )}

                        <div style={{ fontSize: isWinner ? '72px' : '48px', marginBottom: '12px', position: 'relative' }}>
                            {isWinner ? '🏆' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : '🎉'}
                        </div>

                        <h2 style={{
                            fontFamily: 'var(--font-display)', fontSize: isWinner ? '32px' : '24px', fontWeight: 900,
                            background: isWinner ? 'linear-gradient(135deg, #fbbf24, #d97706)' : 'var(--accent-gradient)',
                            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                            marginBottom: '8px', position: 'relative',
                        }}>
                            {isWinner ? `🎉 Congratulations ${student.name}! 🎉` : `You finished #${myRank}!`}
                        </h2>

                        {isWinner && (
                            <p style={{ fontSize: '18px', fontWeight: 700, color: 'var(--rank-gold)', marginBottom: '8px', position: 'relative' }}>
                                🥇 1st Place Winner! You are the CHAMPION! 🥇
                            </p>
                        )}

                        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', margin: '20px 0', flexWrap: 'wrap', position: 'relative' }}>
                            {[
                                { label: 'WPM', value: wpm, color: 'var(--accent-primary)' },
                                { label: 'Accuracy', value: `${accuracy}%`, color: 'var(--accent-success)' },
                                { label: 'Score', value: score, color: 'var(--rank-gold)' },
                                { label: 'Rank', value: `#${myRank}`, color: 'var(--accent-secondary)' },
                            ].map((s, i) => (
                                <div key={i} style={{ padding: '12px 20px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '24px', fontWeight: 800, color: s.color }}>{s.value}</div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>{s.label}</div>
                                </div>
                            ))}
                        </div>

                        {isWinner && prize > 0 && (
                            <div style={{
                                padding: '16px 24px', borderRadius: 'var(--radius-lg)', margin: '16px auto', maxWidth: '400px',
                                background: 'rgba(5,150,105,0.1)', border: '1px solid rgba(5,150,105,0.3)', position: 'relative',
                            }}>
                                <div style={{ fontSize: '24px', fontWeight: 800, color: '#059669', marginBottom: '4px' }}>
                                    💰 Prize: ₹{prize}
                                </div>
                                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
                                    🎉 Badhai ho! Aapke account me ₹{prize} 24 se 48 hours me transfer kiye jayenge.
                                </p>
                            </div>
                        )}

                        {isWinner && prize === 0 && (
                            <p style={{ color: 'var(--text-muted)', fontSize: '14px', position: 'relative' }}>
                                🏅 You dominated this competition! Great typing! 🔥
                            </p>
                        )}
                    </div>
                );
            })()}

            {/* Focus Mode during Active Typing OR Live Rankings when Finished / Waiting */}
            {typingActive && !finished ? (
                <div className="glass-card" style={{
                    textAlign: 'center', padding: '24px 20px',
                    background: 'rgba(37, 99, 235, 0.05)',
                    border: '1px solid rgba(37, 99, 235, 0.2)',
                    borderRadius: 'var(--radius-lg)',
                    marginBottom: '24px'
                }}>
                    <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: '8px',
                        fontWeight: 700, fontSize: '15px', color: 'var(--accent-primary)',
                        marginBottom: '6px'
                    }}>
                        <span>🎯 Focus Mode Active</span>
                        <span style={{
                            fontSize: '11px', padding: '3px 10px', borderRadius: 'var(--radius-full)',
                            background: 'rgba(37, 99, 235, 0.15)', color: 'var(--accent-primary)', fontWeight: 700
                        }}>
                            Distraction-Free
                        </span>
                    </div>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, maxWidth: '600px', marginInline: 'auto', lineHeight: 1.6 }}>
                        Competitor scores are hidden so you can focus 100% on your typing speed and accuracy. Live rankings and leaderboards will be revealed immediately when you finish!
                    </p>
                </div>
            ) : (
                <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{
                        padding: '14px 20px', borderBottom: '1px solid var(--bg-glass-border)',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                            <FiRadio style={{ marginRight: '8px' }} /> Live Rankings
                        </h3>
                        {finished && <span style={{ fontSize: '11px', color: 'var(--accent-success)', fontWeight: 600 }}>🏁 Final Results</span>}
                    </div>
                    {participants.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>No participants yet</div>
                    ) : (
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Rank</th><th>Name</th><th>WPM</th><th>Accuracy</th><th>Score</th><th>Progress</th>
                                </tr>
                            </thead>
                            <tbody>
                                {participants.map(p => (
                                    <tr key={p.id} style={{ background: p.id === student.id ? 'var(--accent-gradient-light)' : undefined }}>
                                        <td style={{
                                            fontFamily: 'var(--font-display)', fontWeight: 800,
                                            color: p.rank <= 3 ? ['var(--rank-gold)', 'var(--rank-silver)', 'var(--rank-bronze)'][p.rank - 1] : 'var(--text-muted)'
                                        }}>
                                            {p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : `#${p.rank}`}
                                        </td>
                                        <td style={{ fontWeight: 600 }}>{p.name} {p.id === student.id ? '(You)' : ''}</td>
                                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>{p.wpm || 0}</td>
                                        <td style={{
                                            fontFamily: 'var(--font-mono)',
                                            color: (p.accuracy || 0) >= 90 ? 'var(--accent-success)' : 'var(--accent-warning)'
                                        }}>{p.accuracy || 0}%</td>
                                        <td style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--rank-gold)' }}>{p.score || 0}</td>
                                        <td>
                                            <div style={{ width: '60px', height: '6px', background: 'var(--bg-glass-border)', borderRadius: '3px' }}>
                                                <div style={{ width: `${p.progress || 0}%`, height: '100%', background: 'var(--accent-gradient)', borderRadius: '3px', transition: 'width 0.5s ease' }} />
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
        </div>
    );
}
