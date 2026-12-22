const { onCall, HttpsError, onRequest } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();
const adminAuth = getAuth();

// ═══════════════════════════════════════════════════════════
// 1. Initialize Super Admin (one-time setup)
// ═══════════════════════════════════════════════════════════
exports.initSuperAdmin = onCall({ region: "asia-south1" }, async (request) => {
    // Only allow if NO superadmin exists yet OR caller is already superadmin
    const { targetEmail } = request.data;
    if (!targetEmail) throw new HttpsError("invalid-argument", "targetEmail is required");

    // Check if any superadmin already exists
    const existingAdmins = await db.collection("superadminData").doc("config").get();
    const initialized = existingAdmins.exists && existingAdmins.data().initialized;

    if (initialized) {
        // Only existing superadmin can re-initialize
        if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
        const callerToken = request.auth.token;
        if (callerToken.role !== "superadmin") {
            throw new HttpsError("permission-denied", "Only existing Super Admin can do this");
        }
    }

    // Find user by email
    let targetUser;
    try {
        targetUser = await adminAuth.getUserByEmail(targetEmail);
    } catch (e) {
        throw new HttpsError("not-found", `No user found with email: ${targetEmail}`);
    }

    // Set custom claims
    await adminAuth.setCustomUserClaims(targetUser.uid, { role: "superadmin" });

    // Also update Firestore user doc
    const userDocRef = db.collection("users").doc(targetUser.uid);
    const userDoc = await userDocRef.get();
    if (userDoc.exists) {
        await userDocRef.update({ role: "superadmin" });
    }

    // Mark as initialized
    await db.collection("superadminData").doc("config").set({
        initialized: true,
        initialSuperAdmin: targetUser.uid,
        initialEmail: targetEmail,
        createdAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    // Log activity
    await db.collection("adminLogs").add({
        action: "INIT_SUPER_ADMIN",
        targetUid: targetUser.uid,
        targetEmail: targetEmail,
        promotedBy: request.auth ? request.auth.uid : "SYSTEM_INIT",
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, uid: targetUser.uid, message: `${targetEmail} is now Super Admin` };
});

// ═══════════════════════════════════════════════════════════
// 2. Promote User to Super Admin (restricted)
// ═══════════════════════════════════════════════════════════
exports.promoteSuperAdmin = onCall({ region: "asia-south1" }, async (request) => {
    // Only superadmin can call
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin can promote");
    }

    const { targetUid } = request.data;
    if (!targetUid) throw new HttpsError("invalid-argument", "targetUid is required");

    // Get target user
    let targetUser;
    try {
        targetUser = await adminAuth.getUser(targetUid);
    } catch (e) {
        throw new HttpsError("not-found", `No user found with UID: ${targetUid}`);
    }

    // Set custom claims
    await adminAuth.setCustomUserClaims(targetUid, { role: "superadmin" });

    // Update Firestore
    const userDocRef = db.collection("users").doc(targetUid);
    if ((await userDocRef.get()).exists) {
        await userDocRef.update({ role: "superadmin" });
    }

    // Log
    await db.collection("adminLogs").add({
        action: "PROMOTE_SUPER_ADMIN",
        promotedBy: request.auth.uid,
        targetUid,
        targetEmail: targetUser.email,
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, message: `${targetUser.email} promoted to Super Admin` };
});

// ═══════════════════════════════════════════════════════════
// 3. Set User Role (admin/user)
// ═══════════════════════════════════════════════════════════
exports.setUserRole = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin can change roles");
    }

    const { targetUid, newRole } = request.data;
    if (!targetUid || !newRole) throw new HttpsError("invalid-argument", "targetUid and newRole required");
    if (!["user", "admin", "superadmin"].includes(newRole)) {
        throw new HttpsError("invalid-argument", "Invalid role");
    }

    await adminAuth.setCustomUserClaims(targetUid, { role: newRole });

    const userDocRef = db.collection("users").doc(targetUid);
    if ((await userDocRef.get()).exists) {
        await userDocRef.update({ role: newRole });
    }

    await db.collection("adminLogs").add({
        action: "SET_ROLE",
        promotedBy: request.auth.uid,
        targetUid,
        newRole,
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, message: `Role set to ${newRole}` };
});

// ═══════════════════════════════════════════════════════════
// 4. Disable/Enable User
// ═══════════════════════════════════════════════════════════
exports.toggleUserAccess = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin");
    }

    const { targetUid, disabled } = request.data;
    if (!targetUid || typeof disabled !== "boolean") {
        throw new HttpsError("invalid-argument", "targetUid and disabled (boolean) required");
    }

    await adminAuth.updateUser(targetUid, { disabled });

    await db.collection("adminLogs").add({
        action: disabled ? "DISABLE_USER" : "ENABLE_USER",
        promotedBy: request.auth.uid,
        targetUid,
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, message: disabled ? "User disabled" : "User enabled" };
});

// ═══════════════════════════════════════════════════════════
// 5. List All Users (paginated)
// ═══════════════════════════════════════════════════════════
exports.listAllUsers = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin");
    }

    const { pageToken, maxResults } = request.data || {};
    const listResult = await adminAuth.listUsers(maxResults || 100, pageToken || undefined);

    const users = listResult.users.map(u => ({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        disabled: u.disabled,
        role: u.customClaims?.role || "user",
        creationTime: u.metadata.creationTime,
        lastSignInTime: u.metadata.lastSignInTime,
    }));

    return {
        users,
        pageToken: listResult.pageToken || null,
    };
});

// ═══════════════════════════════════════════════════════════
// 6. Set Maintenance Mode
// ═══════════════════════════════════════════════════════════
exports.setMaintenanceMode = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin");
    }

    const { enabled, message } = request.data;
    await db.collection("appConfig").doc("maintenance").set({
        enabled: !!enabled,
        message: message || "System under maintenance. Please try again later.",
        updatedBy: request.auth.uid,
        updatedAt: FieldValue.serverTimestamp(),
    });

    await db.collection("adminLogs").add({
        action: enabled ? "MAINTENANCE_ON" : "MAINTENANCE_OFF",
        promotedBy: request.auth.uid,
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true };
});

// ═══════════════════════════════════════════════════════════
// 7. Get Admin Activity Logs
// ═══════════════════════════════════════════════════════════
exports.getAdminLogs = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin");
    }

    const { limit: queryLimit } = request.data || {};
    const snap = await db.collection("adminLogs")
        .orderBy("timestamp", "desc")
        .limit(queryLimit || 50)
        .get();

    const logs = snap.docs.map(d => ({
        id: d.id,
        ...d.data(),
        timestamp: d.data().timestamp?.toDate?.()?.toISOString() || null,
    }));

    return { logs };
});

// ═══════════════════════════════════════════════════════════
// 8. Force Logout All Users (revoke tokens)
// ═══════════════════════════════════════════════════════════
exports.forceLogoutAll = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin");
    }

    const listResult = await adminAuth.listUsers(1000);
    const revokePromises = listResult.users.map(u =>
        adminAuth.revokeRefreshTokens(u.uid)
    );
    await Promise.all(revokePromises);

    await db.collection("adminLogs").add({
        action: "FORCE_LOGOUT_ALL",
        promotedBy: request.auth.uid,
        usersAffected: listResult.users.length,
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, usersAffected: listResult.users.length };
});

// ═══════════════════════════════════════════════════════════
// 9. Create Admin (Super Admin only)
// ═══════════════════════════════════════════════════════════
exports.createAdmin = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin can create admins");
    }

    const { email, password, displayName, instituteName } = request.data;
    if (!email || !password) throw new HttpsError("invalid-argument", "Email and password required");
    if (password.length < 6) throw new HttpsError("invalid-argument", "Password must be at least 6 characters");

    // Create Firebase Auth user
    let newUser;
    try {
        newUser = await adminAuth.createUser({
            email,
            password,
            displayName: displayName || email.split('@')[0],
        });
    } catch (e) {
        throw new HttpsError("already-exists", `Could not create user: ${e.message}`);
    }

    // Set admin role
    await adminAuth.setCustomUserClaims(newUser.uid, { role: "admin" });

    // Create institute
    const instituteRef = await db.collection("institutes").add({
        name: instituteName || `${displayName || email}'s Institute`,
        createdBy: newUser.uid,
        createdAt: FieldValue.serverTimestamp(),
        status: "active",
    });

    // Create Firestore user doc
    await db.collection("users").doc(newUser.uid).set({
        name: displayName || email.split('@')[0],
        email,
        role: "admin",
        instituteId: instituteRef.id,
        instituteName: instituteName || `${displayName || email}'s Institute`,
        createdAt: FieldValue.serverTimestamp(),
        status: "active",
    });

    // Log
    await db.collection("adminLogs").add({
        action: "CREATE_ADMIN",
        createdBy: request.auth.uid,
        targetUid: newUser.uid,
        targetEmail: email,
        instituteName: instituteName || '',
        timestamp: FieldValue.serverTimestamp(),
    });

    return {
        success: true,
        uid: newUser.uid,
        instituteId: instituteRef.id,
        message: `Admin ${email} created successfully`,
    };
});

// ═══════════════════════════════════════════════════════════
// 10. Delete / Terminate Admin (Super Admin only)
// ═══════════════════════════════════════════════════════════
exports.deleteAdmin = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin");
    }

    const { targetUid, action } = request.data; // action: 'suspend' | 'terminate' | 'delete'
    if (!targetUid) throw new HttpsError("invalid-argument", "targetUid required");

    // Get target user info
    let targetUser;
    try {
        targetUser = await adminAuth.getUser(targetUid);
    } catch (e) {
        throw new HttpsError("not-found", `User not found: ${e.message}`);
    }

    // Prevent deleting superadmin
    if (targetUser.customClaims?.role === "superadmin") {
        throw new HttpsError("permission-denied", "Cannot modify a Super Admin account");
    }

    const userDocRef = db.collection("users").doc(targetUid);

    if (action === 'suspend') {
        await adminAuth.updateUser(targetUid, { disabled: true });
        await adminAuth.setCustomUserClaims(targetUid, { role: "user" });
        if ((await userDocRef.get()).exists) {
            await userDocRef.update({ role: "user", status: "suspended", suspendedAt: FieldValue.serverTimestamp() });
        }
    } else if (action === 'terminate') {
        await adminAuth.updateUser(targetUid, { disabled: true });
        await adminAuth.setCustomUserClaims(targetUid, { role: "user" });
        if ((await userDocRef.get()).exists) {
            await userDocRef.update({ role: "user", status: "terminated", terminatedAt: FieldValue.serverTimestamp() });
        }
    } else {
        // Full delete — disable account
        await adminAuth.updateUser(targetUid, { disabled: true });
        await adminAuth.setCustomUserClaims(targetUid, {});
        if ((await userDocRef.get()).exists) {
            await userDocRef.update({ role: "deleted", status: "deleted", deletedAt: FieldValue.serverTimestamp() });
        }
    }

    await db.collection("adminLogs").add({
        action: `ADMIN_${(action || 'delete').toUpperCase()}`,
        promotedBy: request.auth.uid,
        targetUid,
        targetEmail: targetUser.email,
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, message: `Admin ${targetUser.email} — ${action || 'deleted'}` };
});

// ═══════════════════════════════════════════════════════════
// 11. Erase Institute Data (Super Admin only, DESTRUCTIVE)
// ═══════════════════════════════════════════════════════════
exports.eraseInstituteData = onCall({ region: "asia-south1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
    if (request.auth.token.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only Super Admin can erase data");
    }

    const { instituteId, confirmName, confirmCode } = request.data;
    if (!instituteId || !confirmName || !confirmCode) {
        throw new HttpsError("invalid-argument", "instituteId, confirmName, and confirmCode required");
    }

    // Verify institute exists
    const instDoc = await db.collection("institutes").doc(instituteId).get();
    if (!instDoc.exists) throw new HttpsError("not-found", "Institute not found");

    // Verify confirmation name matches
    if (instDoc.data().name !== confirmName) {
        throw new HttpsError("failed-precondition", "Institute name does not match confirmation");
    }

    // Verify confirmation code
    if (confirmCode !== "ERASE-CONFIRM") {
        throw new HttpsError("failed-precondition", "Invalid confirmation code");
    }

    // Delete students for this institute
    const studentsSnap = await db.collection("students").where("instituteId", "==", instituteId).get();
    const batch1 = db.batch();
    studentsSnap.docs.forEach(d => batch1.delete(d.ref));
    if (studentsSnap.size > 0) await batch1.commit();

    // Delete batches for this institute
    const batchesSnap = await db.collection("batches").where("instituteId", "==", instituteId).get();
    const batch2 = db.batch();
    batchesSnap.docs.forEach(d => batch2.delete(d.ref));
    if (batchesSnap.size > 0) await batch2.commit();

    // Delete institute settings sub-collection
    const settingsSnap = await db.collection("institutes").doc(instituteId).collection("settings").get();
    const batch3 = db.batch();
    settingsSnap.docs.forEach(d => batch3.delete(d.ref));
    if (settingsSnap.size > 0) await batch3.commit();

    // Mark institute as erased (don't delete the doc for audit trail)
    await db.collection("institutes").doc(instituteId).update({
        status: "erased",
        erasedAt: FieldValue.serverTimestamp(),
        erasedBy: request.auth.uid,
    });

    // Log
    await db.collection("adminLogs").add({
        action: "ERASE_INSTITUTE_DATA",
        promotedBy: request.auth.uid,
        instituteId,
        instituteName: instDoc.data().name,
        studentsDeleted: studentsSnap.size,
        batchesDeleted: batchesSnap.size,
        timestamp: FieldValue.serverTimestamp(),
    });

    return {
        success: true,
        message: `Institute "${instDoc.data().name}" data erased`,
        studentsDeleted: studentsSnap.size,
        batchesDeleted: batchesSnap.size,
    };
});

// ═══════════════════════════════════════════════════════════
// 12. Create Razorpay Order
// ═══════════════════════════════════════════════════════════
exports.createRazorpayOrder = onCall({ region: "asia-south1", cors: true }, async (request) => {
    const { instituteId, amount, currency, notes, userId } = request.data || {};

    if (!amount || typeof amount !== "number" || amount <= 0) {
        throw new HttpsError("invalid-argument", "A valid amount greater than 0 is required");
    }

    try {
        let keyId, keySecret, paymentMode;

        // If instituteId is provided, load specific keys. Otherwise, fallback to global platform keys.
        if (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "") {
            // Fetch payment settings from Firestore for the specific institute
            const settingsRef = db.collection("institutes")
                .doc(instituteId)
                .collection("settings")
                .doc("payment");
            const settingsSnap = await settingsRef.get();

            if (!settingsSnap.exists) {
                throw new HttpsError("failed-precondition", "Payment gateway is not configured for this institute");
            }

            const data = settingsSnap.data();
            keyId = data.razorpayKeyId;
            keySecret = data.razorpayKeySecret;
            paymentMode = data.paymentMode;
        } else {
            // Fetch global settings
            const publicSnap = await db.collection("appConfig").doc("payment").get();
            const privateSnap = await db.collection("appConfig").doc("payment_private").get();

            if (!publicSnap.exists || !privateSnap.exists) {
                throw new HttpsError("failed-precondition", "Global payment gateway is not configured");
            }

            const publicData = publicSnap.data();
            const privateData = privateSnap.data();

            keyId = publicData.razorpayKey || publicData.razorpayKeyId;
            keySecret = privateData.razorpaySecret || privateData.razorpayKeySecret;
            paymentMode = publicData.paymentMode || "test";
        }

        if (!keyId || !keySecret) {
            throw new HttpsError("failed-precondition", "Razorpay credentials are not fully configured");
        }

        const Razorpay = require("razorpay");
        const razorpay = new Razorpay({
            key_id: keyId,
            key_secret: keySecret,
        });

        const amountInPaise = Math.round(amount * 100);
        const options = {
            amount: amountInPaise,
            currency: currency || "INR",
            receipt: `rcpt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            notes: notes || {},
        };

        const order = await razorpay.orders.create(options);

        // Save order details to Firestore
        const paymentDocData = {
            orderId: order.id,
            amount: amount, // standard amount in Rupees
            amountInPaise: order.amount,
            currency: order.currency,
            receipt: order.receipt,
            status: "created",
            mode: paymentMode || "test",
            userId: userId || null,
            createdAt: FieldValue.serverTimestamp(),
            metadata: notes || {},
        };

        if (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "") {
            await db.collection("institutes")
                .doc(instituteId)
                .collection("payments")
                .doc(order.id)
                .set(paymentDocData);
        } else {
            await db.collection("payments")
                .doc(order.id)
                .set(paymentDocData);
        }

        return {
            keyId: keyId,
            orderId: order.id,
            amount: order.amount, // in paise
            currency: order.currency,
        };
    } catch (error) {
        console.error("Error creating Razorpay order:", error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError("internal", error.message || "Failed to create Razorpay order");
    }
});

// ═══════════════════════════════════════════════════════════
// 13. Verify Razorpay Payment Signature
// ═══════════════════════════════════════════════════════════
exports.verifyRazorpayPayment = onCall({ region: "asia-south1", cors: true }, async (request) => {
    const { instituteId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = request.data || {};

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        throw new HttpsError("invalid-argument", "Missing required verification fields");
    }

    try {
        let keySecret;

        if (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "") {
            const settingsRef = db.collection("institutes")
                .doc(instituteId)
                .collection("settings")
                .doc("payment");
            const settingsSnap = await settingsRef.get();

            if (!settingsSnap.exists) {
                throw new HttpsError("failed-precondition", "Payment configuration not found");
            }

            keySecret = settingsSnap.data().razorpayKeySecret;
        } else {
            const privateSnap = await db.collection("appConfig").doc("payment_private").get();
            if (!privateSnap.exists) {
                throw new HttpsError("failed-precondition", "Global payment configuration not found");
            }
            keySecret = privateSnap.data().razorpaySecret || privateSnap.data().razorpayKeySecret;
        }

        if (!keySecret) {
            throw new HttpsError("failed-precondition", "Razorpay secret key not found");
        }

        // Verify signature
        const crypto = require("crypto");
        const generatedSignature = crypto
            .createHmac("sha256", keySecret)
            .update(razorpayOrderId + "|" + razorpayPaymentId)
            .digest("hex");

        const isValid = generatedSignature === razorpaySignature;

        const paymentRef = (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "")
            ? db.collection("institutes").doc(instituteId).collection("payments").doc(razorpayOrderId)
            : db.collection("payments").doc(razorpayOrderId);

        const paymentSnap = await paymentRef.get();

        // Avoid duplicate updates or duplicate actions if already processed
        if (paymentSnap.exists && paymentSnap.data().status === "success") {
            return { success: true };
        }

        if (isValid) {
            // Update Firestore log to success
            await paymentRef.set({
                status: "success",
                paymentId: razorpayPaymentId,
                signature: razorpaySignature,
                completedAt: FieldValue.serverTimestamp(),
            }, { merge: true });

            return { success: true };
        } else {
            // Update Firestore log to failed
            await paymentRef.set({
                status: "failed",
                paymentId: razorpayPaymentId,
                signature: razorpaySignature,
                error: "Signature verification failed",
                completedAt: FieldValue.serverTimestamp(),
            }, { merge: true });

            return { success: false, error: "Signature verification failed" };
        }
    } catch (error) {
        console.error("Error verifying Razorpay payment:", error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError("internal", error.message || "Failed to verify Razorpay payment");
    }
});

// ═══════════════════════════════════════════════════════════
// 14. Razorpay Webhook Receiver
// ═══════════════════════════════════════════════════════════
exports.razorpayWebhook = onRequest({ region: "asia-south1" }, async (req, res) => {
    // Only allow POST requests
    if (req.method !== "POST") {
        return res.status(405).send("Method Not Allowed");
    }

    const { instituteId } = req.query;
    const signature = req.headers["x-razorpay-signature"];
    if (!signature) {
        return res.status(400).send("Missing x-razorpay-signature header");
    }

    try {
        let webhookSecret;

        // If instituteId is provided, get specific webhook secret. Otherwise, get global webhook secret.
        if (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "") {
            const settingsRef = db.collection("institutes")
                .doc(instituteId)
                .collection("settings")
                .doc("payment");
            const settingsSnap = await settingsRef.get();

            if (!settingsSnap.exists) {
                return res.status(400).send("Payment settings not found for this institute");
            }

            webhookSecret = settingsSnap.data().razorpayWebhookSecret;
        } else {
            const privateSnap = await db.collection("appConfig").doc("payment_private").get();
            if (!privateSnap.exists) {
                return res.status(400).send("Global payment settings not found");
            }
            webhookSecret = privateSnap.data().razorpayWebhookSecret || privateSnap.data().razorpaySecret;
        }

        if (!webhookSecret) {
            return res.status(400).send("Webhook secret not configured");
        }

        // Verify webhook signature
        const crypto = require("crypto");
        const computedSignature = crypto
            .createHmac("sha256", webhookSecret)
            .update(req.rawBody)
            .digest("hex");

        if (computedSignature !== signature) {
            return res.status(400).send("Invalid webhook signature");
        }

        // Extract payload details
        const event = req.body.event;
        const payload = req.body.payload;

        if (event === "payment.captured") {
            const paymentEntity = payload.payment.entity;
            const orderId = paymentEntity.order_id;
            const paymentId = paymentEntity.id;
            const amountInPaise = paymentEntity.amount;

            if (orderId) {
                const paymentRef = (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "")
                    ? db.collection("institutes").doc(instituteId).collection("payments").doc(orderId)
                    : db.collection("payments").doc(orderId);
                
                const snap = await paymentRef.get();
                if (!snap.exists || snap.data().status !== "success") {
                    await paymentRef.set({
                        status: "success",
                        paymentId: paymentId,
                        amount: amountInPaise / 100,
                        amountInPaise: amountInPaise,
                        currency: paymentEntity.currency,
                        webhookVerified: true,
                        completedAt: FieldValue.serverTimestamp(),
                    }, { merge: true });
                    console.log(`Payment successful logged via Webhook: ${paymentId} for Order: ${orderId}`);
                }
            }
        } else if (event === "payment.failed") {
            const paymentEntity = payload.payment.entity;
            const orderId = paymentEntity.order_id;
            const paymentId = paymentEntity.id;
            const errorDescription = paymentEntity.error_description || "Payment failed";

            if (orderId) {
                const paymentRef = (instituteId && instituteId !== "undefined" && instituteId !== "null" && instituteId.trim() !== "")
                    ? db.collection("institutes").doc(instituteId).collection("payments").doc(orderId)
                    : db.collection("payments").doc(orderId);
                
                await paymentRef.set({
                    status: "failed",
                    paymentId: paymentId,
                    error: errorDescription,
                    webhookVerified: true,
                    completedAt: FieldValue.serverTimestamp(),
                }, { merge: true });
                console.log(`Payment failed logged via Webhook: ${paymentId} for Order: ${orderId}`);
            }
        }

        return res.status(200).send("OK");
    } catch (error) {
        console.error("Webhook processing error:", error);
        return res.status(500).send("Internal Server Error");
    }
});

// ═══════════════════════════════════════════════════════════
// 15. SECURE STUDENT AUTHENTICATION (Salted Hash & Custom Token)
// ═══════════════════════════════════════════════════════════
const crypto = require("crypto");

function hashStudentPassword(password, salt) {
    if (!salt) {
        salt = crypto.randomBytes(16).toString("hex");
    }
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 32, "sha256").toString("hex");
    return { hash, salt };
}

function verifyStudentPassword(password, storedHash, storedSalt) {
    if (!password || !storedHash || !storedSalt) return false;
    const { hash } = hashStudentPassword(password, storedSalt);
    return hash === storedHash;
}

exports.studentLogin = onCall({ region: "asia-south1", cors: true }, async (request) => {
    const { studentId, password, forceOverride, deviceInfo, location } = request.data || {};

    if (!studentId || !password) {
        throw new HttpsError("invalid-argument", "Student ID and Password are required.");
    }

    const trimmedId = String(studentId).trim().toUpperCase();
    const trimmedPassword = String(password).trim();

    // 1. Find the student doc by ID or studentId field
    let studentDocSnap = await db.collection("students").doc(trimmedId).get();
    let studentDocId = trimmedId;

    if (!studentDocSnap.exists) {
        const qSnap = await db.collection("students").where("studentId", "==", trimmedId).limit(1).get();
        if (qSnap.empty) {
            throw new HttpsError("not-found", "Student ID not found. Ask your admin for correct credentials.");
        }
        studentDocSnap = qSnap.docs[0];
        studentDocId = studentDocSnap.id;
    }

    const studentData = studentDocSnap.data();

    // 2. Check disabled / suspended status
    const status = studentData.status || "active";
    if (status === "disabled" || status === "suspended") {
        if (studentData.disableUntil && new Date(studentData.disableUntil) <= new Date()) {
            // Auto re-enable expired suspension
            await db.collection("students").doc(studentDocId).update({
                status: "active",
                disableNote: "",
                disabledAt: null,
                disableUntil: null,
            });
            studentData.status = "active";
        } else {
            return {
                success: false,
                status: "disabled",
                disabledStudent: {
                    disableNote: studentData.disableNote || "Your account has been temporarily disabled by the administrator.",
                    disabledAt: studentData.disabledAt || null,
                    disableUntil: studentData.disableUntil || null,
                    status,
                },
            };
        }
    }

    // 3. Password Verification & Auto-Migration
    let passwordValid = false;
    if (studentData.passwordHash && studentData.passwordSalt) {
        // Modern salted hash check
        passwordValid = verifyStudentPassword(trimmedPassword, studentData.passwordHash, studentData.passwordSalt);
    } else if (studentData.password) {
        // Legacy plaintext password check
        if (String(studentData.password).trim() === trimmedPassword) {
            passwordValid = true;
            // Transparent Safe Migration to Salted Hash!
            const { hash, salt } = hashStudentPassword(trimmedPassword);
            await db.collection("students").doc(studentDocId).update({
                passwordHash: hash,
                passwordSalt: salt,
                password: FieldValue.delete(), // Wipe plaintext password!
                migratedAt: FieldValue.serverTimestamp(),
            });
        }
    }

    if (!passwordValid) {
        throw new HttpsError("unauthenticated", "Incorrect password. Please try again.");
    }

    // 4. Single-Device Session Check
    const SESSION_DURATION = 60 * 60 * 1000; // 1 hour
    const sessionRef = db.collection("student_sessions").doc(studentDocId);
    const sessionSnap = await sessionRef.get();

    if (sessionSnap.exists && !forceOverride) {
        const sesData = sessionSnap.data();
        const sesAge = Date.now() - (sesData.loginAt || 0);
        if (sesAge < SESSION_DURATION) {
            return {
                success: false,
                duplicateDevice: true,
                message: "This account is currently active on another device.",
            };
        }
    }

    const now = Date.now();
    const deviceToken = `${now}_${Math.random().toString(36).slice(2, 10)}`;

    // 5. Register session in Firestore
    await sessionRef.set({
        studentId: studentData.studentId || studentDocId,
        studentName: studentData.name,
        instituteId: studentData.instituteId || "",
        batch: studentData.batch || "",
        deviceToken,
        loginAt: now,
        device: deviceInfo?.device || "Desktop",
        browser: deviceInfo?.browser || "Browser",
        updatedAt: FieldValue.serverTimestamp(),
    });

    // 6. Log session in session_logs
    try {
        await db.collection("session_logs").add({
            studentId: studentData.studentId || studentDocId,
            studentName: studentData.name,
            instituteId: studentData.instituteId || "",
            loginAt: new Date().toISOString(),
            location: location || "Unknown Location",
            device: deviceInfo?.device || "Desktop",
            browser: deviceInfo?.browser || "Browser",
            os: deviceInfo?.os || "Other",
            platform: deviceInfo?.platform || "",
            sessionDurationMs: SESSION_DURATION,
        });
    } catch (logErr) {
        console.warn("Session log creation failed:", logErr);
    }

    // 7. Create Firebase Auth Custom Token for the student
    const studentUid = `student_${studentDocId}`;
    const customToken = await adminAuth.createCustomToken(studentUid, {
        role: "student",
        studentId: studentData.studentId || studentDocId,
        instituteId: studentData.instituteId || "",
        batch: studentData.batch || "",
    });

    // 8. Return sanitized payload (password and salt NEVER returned!)
    return {
        success: true,
        customToken,
        deviceToken,
        loginTime: now,
        student: {
            id: studentDocId,
            studentId: studentData.studentId || studentDocId,
            name: studentData.name,
            instituteId: studentData.instituteId || "",
            batch: studentData.batch || "",
            status: studentData.status || "active",
            role: "student",
        },
    };
});

exports.changeStudentPassword = onCall({ region: "asia-south1", cors: true }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Authentication required");

    const { targetStudentId, newPassword } = request.data || {};
    if (!targetStudentId || !newPassword) {
        throw new HttpsError("invalid-argument", "Student ID and new password are required");
    }

    const callerToken = request.auth.token;
    const isStudentSelf = request.auth.uid === `student_${targetStudentId}`;
    const isAdmin = callerToken.role === "admin" || callerToken.role === "superadmin";

    if (!isStudentSelf && !isAdmin) {
        throw new HttpsError("permission-denied", "Unauthorized to change this password");
    }

    const studentRef = db.collection("students").doc(targetStudentId);
    const snap = await studentRef.get();
    if (!snap.exists) throw new HttpsError("not-found", "Student not found");

    const { hash, salt } = hashStudentPassword(String(newPassword).trim());
    await studentRef.update({
        passwordHash: hash,
        passwordSalt: salt,
        password: FieldValue.delete(), // ensure no plaintext password remains
        updatedAt: FieldValue.serverTimestamp(),
    });

    // Invalidate existing sessions to force re-login with new password
    await db.collection("student_sessions").doc(targetStudentId).delete().catch(() => {});

    return { success: true, message: "Password updated securely." };
});

// ═══════════════════════════════════════════════════════════
// 16. SERVER-AUTHORITATIVE COMPETITION SCORING ENGINE
// ═══════════════════════════════════════════════════════════

/**
 * Replays keystroke log against reference paragraph to verify true keystrokes, errors and timing
 */
function replayKeystrokes(paragraph, keystrokes, startTimeMs, maxDurationSec) {
    if (!Array.isArray(keystrokes) || keystrokes.length === 0) {
        return null;
    }

    let charIndex = 0;
    let correctChars = 0;
    let incorrectChars = 0;
    let mistakes = 0;
    let backspaceCount = 0;
    let totalTyped = 0;
    let lastTimestamp = startTimeMs;
    let prevKeystrokeTs = null;
    const charStates = new Array(paragraph.length).fill("pending");

    for (let i = 0; i < keystrokes.length; i++) {
        const event = keystrokes[i];
        if (!event || typeof event !== "object") continue;

        const { key, timestamp } = event;
        const ts = Number(timestamp) || lastTimestamp;

        // Anti-Cheat: Reject timestamps that go backwards
        if (ts < startTimeMs || ts < lastTimestamp - 100) {
            continue; // Ignore replayed / impossible backwards timestamps
        }
        lastTimestamp = Math.max(lastTimestamp, ts);

        // Anti-Cheat: Minimum realistic keystroke interval check (e.g. impossible bot burst)
        if (prevKeystrokeTs !== null && (ts - prevKeystrokeTs) < 10) {
            // Less than 10ms between keystrokes is physically impossible for human typists
            mistakes++;
        }
        prevKeystrokeTs = ts;

        if (key === "Backspace") {
            backspaceCount++;
            if (charIndex > 0) {
                const prevIdx = charIndex - 1;
                const prevCharState = charStates[prevIdx];
                if (prevCharState === "correct") {
                    correctChars = Math.max(0, correctChars - 1);
                } else if (prevCharState === "incorrect") {
                    incorrectChars = Math.max(0, incorrectChars - 1);
                }
                charStates[prevIdx] = "pending";
                charIndex = prevIdx;
            }
            continue;
        }

        if (typeof key !== "string" || key.length !== 1) {
            continue;
        }

        if (charIndex >= paragraph.length) {
            break;
        }

        const expected = paragraph[charIndex];
        const isCorrect = key === expected;

        charStates[charIndex] = isCorrect ? "correct" : "incorrect";
        totalTyped++;
        if (isCorrect) {
            correctChars++;
        } else {
            incorrectChars++;
            mistakes++;
        }
        charIndex++;
    }

    return {
        correctChars,
        incorrectChars,
        mistakes,
        backspaceCount,
        totalTyped,
        charIndex,
    };
}

/**
 * Server-authoritative calculation of WPM, Accuracy, and Score
 */
function calculateAuthoritativeScore(correctChars, totalTyped, elapsedSeconds) {
    const safeElapsed = Math.max(0.1, Number(elapsedSeconds) || 0);
    const safeCorrect = Math.max(0, Number(correctChars) || 0);
    const safeTotal = Math.max(safeCorrect, Number(totalTyped) || safeCorrect);

    // Standard 5-character normalized WPM: WPM = (correctChars / 5) / (elapsedSeconds / 60)
    const minutes = safeElapsed / 60;
    const rawWpm = (safeCorrect / 5) / minutes;
    const wpm = Math.min(250, Math.round(rawWpm * 10) / 10); // Cap at 250 WPM (human limit)

    // Accuracy: (correctChars / totalTyped) * 100
    const rawAccuracy = safeTotal > 0 ? (safeCorrect / safeTotal) * 100 : 100;
    const accuracy = Math.min(100, Math.max(0, Math.round(rawAccuracy * 10) / 10));

    // Score: WPM * (Accuracy / 100)
    const score = Math.round((wpm * (accuracy / 100)) * 10) / 10;

    return { wpm, accuracy, score };
}

exports.submitPlaygroundResult = onCall({ region: "asia-south1", cors: true }, async (request) => {
    const {
        studentId,
        deviceToken,
        keystrokes,
        correctCharsClaim,
        totalTypedClaim,
        mistakesClaim,
        backspaceCountClaim,
    } = request.data || {};

    if (!studentId) {
        throw new HttpsError("invalid-argument", "studentId is required");
    }

    // 1. Verify student identity and active session
    const sessionSnap = await db.collection("student_sessions").doc(studentId).get();
    if (!sessionSnap.exists) {
        throw new HttpsError("unauthenticated", "No active session found for student. Please log in.");
    }
    const sessionData = sessionSnap.data();
    if (deviceToken && sessionData.deviceToken !== deviceToken) {
        throw new HttpsError("permission-denied", "Session invalid or logged in from another device.");
    }

    // 2. Load active competition settings
    const settingsSnap = await db.collection("settings").doc("playground").get();
    if (!settingsSnap.exists) {
        throw new HttpsError("failed-precondition", "Playground competition settings not configured.");
    }
    const settings = settingsSnap.data();
    const paragraph = settings.paragraph || "";
    const totalDuration = Number(settings.duration) || 60;
    const startedAtMs = settings.startedAt ? new Date(settings.startedAt).getTime() : Date.now() - (totalDuration * 1000);

    const now = Date.now();
    const elapsedSeconds = Math.min(totalDuration, Math.max(0.1, (now - startedAtMs) / 1000));

    // 3. Server Authoritative Validation & Anti-Cheat 2.0 Assessment
    let finalCorrectChars = Number(correctCharsClaim) || 0;
    let finalTotalTyped = Number(totalTypedClaim) || finalCorrectChars;
    let finalMistakes = Number(mistakesClaim) || 0;
    let finalBackspaces = Number(backspaceCountClaim) || 0;

    const antiCheatFlags = [];
    let riskScore = 0;

    // Merge any client-detected telemetry flags (e.g. paste, copy, tab switch)
    if (Array.isArray(request.data?.clientFlags)) {
        for (const cf of request.data.clientFlags) {
            if (cf && cf.type) {
                antiCheatFlags.push({
                    type: cf.type,
                    severity: cf.severity || "LOW",
                    timestamp: cf.timestamp || Date.now(),
                    details: cf.details || "Client behavioral telemetry event",
                });
                if (cf.type === "PASTE_ATTEMPT") riskScore += 15;
                else if (cf.type === "TAB_SWITCH") riskScore += 15;
                else if (cf.type === "FOCUS_LOSS") riskScore += 8;
            }
        }
    }

    // If client supplied detailed keystrokes, replay them authoritatively and inspect rhythm
    if (Array.isArray(keystrokes) && keystrokes.length > 0) {
        const replayed = replayKeystrokes(paragraph, keystrokes, startedAtMs, totalDuration);
        if (replayed) {
            finalCorrectChars = replayed.correctChars;
            finalTotalTyped = replayed.totalTyped;
            finalMistakes = replayed.mistakes;
            finalBackspaces = replayed.backspaceCount;
        }

        // Keystroke intervals check
        const intervals = [];
        let impossibleIntervals = 0;
        for (let i = 1; i < keystrokes.length; i++) {
            const dt = keystrokes[i].timestamp - keystrokes[i - 1].timestamp;
            if (dt >= 0) {
                intervals.push(dt);
                if (dt < 15) impossibleIntervals++;
            }
        }

        if (impossibleIntervals >= 3) {
            antiCheatFlags.push({
                type: "IMPOSSIBLE_INTERVAL",
                severity: "HIGH",
                timestamp: Date.now(),
                details: `${impossibleIntervals} keystrokes had interval < 15ms`,
            });
            riskScore += 30;
        }

        if (intervals.length >= 15) {
            const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
            const variance = intervals.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / intervals.length;
            const stdDev = Math.sqrt(variance);
            if (stdDev < 8 && avg < 150) {
                antiCheatFlags.push({
                    type: "ROBOTIC_RHYTHM",
                    severity: "HIGH",
                    timestamp: Date.now(),
                    details: `Robotic uniform interval (StdDev: ${stdDev.toFixed(1)}ms, Avg: ${avg.toFixed(1)}ms)`,
                });
                riskScore += 25;
            }
        }
    }

    // Sanitize bounds against actual text
    finalCorrectChars = Math.min(paragraph.length, Math.max(0, finalCorrectChars));
    finalTotalTyped = Math.max(finalCorrectChars, finalTotalTyped);

    // Compute verified scores (ignoring any manipulated client scores)
    const { wpm, accuracy, score } = calculateAuthoritativeScore(finalCorrectChars, finalTotalTyped, elapsedSeconds);
    const progress = paragraph.length > 0 ? Math.min(100, Math.round((finalCorrectChars / paragraph.length) * 100)) : 100;

    if (wpm > 200) {
        antiCheatFlags.push({
            type: "SUSPICIOUS_SPEED",
            severity: "HIGH",
            timestamp: Date.now(),
            details: `Calculated speed ${wpm} WPM exceeds 200 WPM threshold`,
        });
        riskScore += 25;
    }

    const finalRiskScore = Math.min(100, riskScore);
    let severity = "LOW";
    if (finalRiskScore >= 75) severity = "CRITICAL";
    else if (finalRiskScore >= 50) severity = "HIGH";
    else if (finalRiskScore >= 25) severity = "MEDIUM";

    const authoritativeResult = {
        name: sessionData.studentName || "Student",
        studentId: sessionData.studentId || studentId,
        instituteId: sessionData.instituteId || "",
        batch: sessionData.batch || "",
        wpm,
        accuracy,
        score,
        mistakes: finalMistakes,
        backspaceCount: finalBackspaces,
        totalTyped: finalTotalTyped,
        correctChars: finalCorrectChars,
        progress,
        finished: true,
        finishedAt: new Date().toISOString(),
        serverVerified: true,
        antiCheatRiskScore: finalRiskScore,
        antiCheatSeverity: severity,
        antiCheatFlags,
        reviewStatus: finalRiskScore >= 50 ? "pending_review" : "auto_cleared",
        updatedAt: FieldValue.serverTimestamp(),
    };

    // 4. Save to playground_participants
    await db.collection("playground_participants").doc(studentId).set(authoritativeResult, { merge: true });

    return {
        success: true,
        verifiedResult: authoritativeResult,
    };
});

exports.reviewParticipantAntiCheat = onCall({ region: "asia-south1", cors: true }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Authentication required");
    const callerToken = request.auth.token;
    if (callerToken.role !== "admin" && callerToken.role !== "superadmin") {
        throw new HttpsError("permission-denied", "Only administrators can perform Anti-Cheat reviews");
    }

    const { participantId, decision, reviewNote } = request.data || {};
    if (!participantId || (decision !== "verified" && decision !== "disqualified")) {
        throw new HttpsError("invalid-argument", "participantId and valid decision ('verified' | 'disqualified') required");
    }

    const partRef = db.collection("playground_participants").doc(participantId);
    const snap = await partRef.get();
    if (!snap.exists) throw new HttpsError("not-found", "Participant not found");

    const updates = {
        reviewStatus: decision,
        reviewedBy: request.auth.uid,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewNote: reviewNote || "",
    };

    if (decision === "disqualified") {
        updates.disqualified = true;
        updates.score = 0; // zero out score on authoritative disqualification
    } else {
        updates.disqualified = false;
    }

    await partRef.update(updates);

    // Audit log
    await db.collection("adminLogs").add({
        action: decision === "disqualified" ? "DISQUALIFY_PARTICIPANT" : "VERIFY_PARTICIPANT",
        adminUid: request.auth.uid,
        targetParticipantId: participantId,
        reviewNote: reviewNote || "",
        timestamp: FieldValue.serverTimestamp(),
    });

    return { success: true, message: `Participant marked as ${decision}` };
});
