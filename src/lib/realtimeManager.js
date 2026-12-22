/**
 * Realtime Scalability Manager
 * Throttles high-frequency typing telemetry writes to Firestore
 * Manages network disconnection / reconnection buffering
 */

import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export class RealtimeTelemetryBroadcaster {
    constructor(studentId, throttleIntervalMs = 500) {
        this.studentId = studentId;
        this.throttleIntervalMs = throttleIntervalMs;
        this.lastWriteTime = 0;
        this.pendingPayload = null;
        this.timer = null;
        this.isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

        if (typeof window !== 'undefined') {
            this.handleOnline = () => {
                this.isOnline = true;
                this.flush();
            };
            this.handleOffline = () => {
                this.isOnline = false;
            };

            window.addEventListener('online', this.handleOnline);
            window.addEventListener('offline', this.handleOffline);
        }
    }

    setThrottleInterval(ms) {
        if (typeof ms === 'number' && ms > 0) {
            this.throttleIntervalMs = ms;
        }
    }

    /**
     * Queues telemetry and flushes adaptively to Firestore
     */
    queue(payload, forceImmediate = false) {
        this.pendingPayload = {
            ...payload,
            updatedAt: new Date().toISOString(),
        };

        const now = Date.now();
        const timeSinceLast = now - this.lastWriteTime;

        if (forceImmediate || timeSinceLast >= this.throttleIntervalMs) {
            this.flush();
        } else if (!this.timer) {
            this.timer = setTimeout(() => {
                this.timer = null;
                this.flush();
            }, this.throttleIntervalMs - timeSinceLast);
        }
    }

    /**
     * Flushes pending payload to Firestore
     */
    async flush() {
        if (!this.pendingPayload || !this.studentId) return;

        const payloadToSend = this.pendingPayload;
        this.pendingPayload = null;
        this.lastWriteTime = Date.now();

        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }

        try {
            await setDoc(doc(db, 'playground_participants', this.studentId), payloadToSend, { merge: true });
        } catch (err) {
            console.warn('Telemetry write buffered due to network:', err);
            // Re-queue payload for retry on reconnect
            this.pendingPayload = payloadToSend;
        }
    }

    /**
     * Cleanup listeners on unmount
     */
    destroy() {
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        if (typeof window !== 'undefined') {
            window.removeEventListener('online', this.handleOnline);
            window.removeEventListener('offline', this.handleOffline);
        }
    }
}
