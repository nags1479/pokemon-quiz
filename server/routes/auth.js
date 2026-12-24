const express = require("express");
const bcrypt = require("bcryptjs");
const { requireAuth, requireAdmin, requireOwner } = require("../middleware/authMiddleware");
const { deriveKey } = require("altcha-lib/algorithms/pbkdf2");
const { createClient } = require("@supabase/supabase-js");
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const { createChallenge, verifySolution } = require("altcha-lib");
const ALTCHA_HMAC_KEY = process.env.ALTCHA_HMAC_KEY || "pokemon_quiz_fallback_hmac_key_123";

const router = express.Router();
const OWNER_USERNAME = "nags1479";
const rateLimitStore = new Map();

function rateLimit(keyPrefix, maxAttempts, windowMs) {
    return (req, res, next) => {
        const ip = req.ip || req.connection.remoteAddress || "unknown";
        const key = keyPrefix + ":" + ip;
        const now = Date.now();
        const record = rateLimitStore.get(key);
        if (!record || now > record.resetTime) {
            rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
            return next();
        }
        if (record.count >= maxAttempts) {
            const mins = Math.ceil((record.resetTime - now) / 60000);
            return res.status(429).json({ success: false, message: "Too many attempts. Try again in " + mins + " minute(s)." });
        }
        record.count += 1;
        next();
    };
}

const registerLimiter = rateLimit("register", 5, 3600000);
const loginLimiter = rateLimit("login", 10, 900000);

router.get("/altcha-challenge", async (req, res) => {
    try {
        const challenge = await createChallenge({ algorithm: "PBKDF2/SHA-256", cost: 50000, deriveKey, hmacSignatureSecret: ALTCHA_HMAC_KEY });
        return res.json(challenge);
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
});

router.post("/register", registerLimiter, async (req, res) => {
    try {
        const rawIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
        const username = String(req.body.username || "").trim();
        if (rawIp && username.toLowerCase() !== OWNER_USERNAME.toLowerCase()) {
            const { data: ipRow } = await supabaseAdmin.from("registered_ips").select("username").eq("ip", rawIp).maybeSingle();
            if (ipRow) return res.status(403).json({ success: false, message: "An account (" + ipRow.username + ") has already been created from this IP address." });
        }
        const password = String(req.body.password || "");
        const age = Number(req.body.age);
        const securityQuestion = String(req.body.securityQuestion || "").trim();
        const securityAnswer = String(req.body.securityAnswer || "").trim();
        const altchaPayload = req.body.altcha;
        if (req.body.acceptedTerms !== true) return res.status(400).json({ success: false, message: "Please read and accept the Terms & Chat Safety Rules first." });

        if (!altchaPayload) return res.status(400).json({ success: false, message: "Please complete the robot check." });
        const decodedAltcha = JSON.parse(Buffer.from(altchaPayload, "base64").toString("utf8"));
        const verification = await verifySolution({ challenge: decodedAltcha.challenge, solution: decodedAltcha.solution, deriveKey, hmacSignatureSecret: ALTCHA_HMAC_KEY });
        if (!verification || !verification.verified) return res.status(400).json({ success: false, message: "Robot verification failed." });

        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ success: false, message: "Username must be 3-20 characters." });
        if (password.length < 8 || password.length > 128) return res.status(400).json({ success: false, message: "Password must be 8-128 characters." });
        if (!Number.isInteger(age) || age < 5 || age > 120) return res.status(400).json({ success: false, message: "Enter a valid age." });
        if (securityQuestion.length < 5 || securityQuestion.length > 120) return res.status(400).json({ success: false, message: "Enter a recovery question (5-120 chars)." });
        if (securityAnswer.length < 3 || securityAnswer.length > 60) return res.status(400).json({ success: false, message: "Enter a secret answer (3-60 chars)." });
        if (username.toLowerCase() === "guest") return res.status(400).json({ success: false, message: "Guest cannot be used." });

        const { data: existingRows } = await supabaseAdmin.from("profiles").select("username").ilike("username", username).limit(1);
        if (existingRows && existingRows.length > 0) return res.status(409).json({ success: false, message: "Username already exists." });

        const passwordHash = await bcrypt.hash(password, 12);
        const securityAnswerHash = await bcrypt.hash(securityAnswer.toLowerCase(), 10);
        const ageGroup = age < 18 ? "Child" : "Adult";
        const isOwnerName = username.toLowerCase() === OWNER_USERNAME.toLowerCase();

        const { error: insertErr } = await supabaseAdmin.from("profiles").insert({
            username, password_hash: passwordHash, age, age_group: ageGroup,
            role: isOwnerName ? "Owner" : "Player", status: "Online", is_protected: isOwnerName,
            score: 0, xp: 0, level: 1, coins: 0, daily_streak: 0, collection: [], achievements: [],
            security_question: securityQuestion, security_answer_hash: securityAnswerHash, accepted_terms: true
        });

        if (insertErr) return res.status(500).json({ success: false, message: insertErr.message });
        if (rawIp && !isOwnerName) await supabaseAdmin.from("registered_ips").upsert({ ip: rawIp, username });
        return res.json({ success: true, message: "Account created successfully." });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
});

router.post("/login", loginLimiter, async (req, res) => {
    try {
        const username = String(req.body.username || "").trim();
        const password = String(req.body.password || "");
        if (!username || !password) return res.status(400).json({ success: false, message: "Enter username and password." });

        const { data: rows, error } = await supabaseAdmin.from("profiles").select("*").ilike("username", username).limit(1);
        const user = rows && rows[0];
        if (error || !user || !user.password_hash) return res.status(401).json({ success: false, message: "Invalid username or password." });
        if (user.is_banned) return res.status(403).json({ success: false, message: "This account has been banned." });

        const ok = await bcrypt.compare(password, user.password_hash);
        if (!ok) return res.status(401).json({ success: false, message: "Invalid username or password." });

        const finalRole = user.username.toLowerCase() === OWNER_USERNAME.toLowerCase() ? "Owner" : (user.role || "Player");
        req.session.regenerate((regenErr) => {
            if (regenErr) return res.status(500).json({ success: false, message: "Session error." });
            req.session.user = { id: user.username, username: user.username, role: finalRole };
            req.session.save(() => {
                return res.json({
                    success: true, message: "Login successful.",
                    user: {
                        id: user.username, username: user.username, role: finalRole,
                        age: user.age || 18, age_group: user.age_group || "Adult", status: user.status || "Online",
                        score: user.score || 0, xp: user.xp || 0, level: user.level || 1, coins: user.coins || 0,
                        collection: Array.isArray(user.collection) ? user.collection : [],
                        achievements: Array.isArray(user.achievements) ? user.achievements : [],
                        settings: {}, daily_streak: user.daily_streak || 0, accepted_terms: Boolean(user.accepted_terms)
                    }
                });
            });
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
});

const recoveryAttempts = new Map();

router.post("/recovery-question", async (req, res) => {
    const username = String(req.body.username || "").trim();
    if (!username) return res.status(400).json({ success: false, message: "Enter your username first." });
    const { data: rows } = await supabaseAdmin.from("profiles").select("username, security_question").ilike("username", username).limit(1);
    const user = rows && rows[0];
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    if (!user.security_question) return res.status(400).json({ success: false, message: "No security question set on this account." });
    return res.json({ success: true, username: user.username, question: user.security_question });
});

router.post("/reset-password", async (req, res) => {
    try {
        const ip = req.ip || "unknown";
        const now = Date.now();
        const attempts = (recoveryAttempts.get(ip) || []).filter(t => now - t < 3600000);
        if (attempts.length >= 5) return res.status(429).json({ success: false, message: "Too many reset attempts." });
        attempts.push(now);
        recoveryAttempts.set(ip, attempts);

        const username = String(req.body.username || "").trim();
        const answer = String(req.body.securityAnswer || "").trim().toLowerCase();
        const newPassword = String(req.body.newPassword || "");
        if (!username || !answer || newPassword.length < 8) return res.status(400).json({ success: false, message: "Fill in all fields (8+ chars)." });

        const { data: rows } = await supabaseAdmin.from("profiles").select("username, security_answer_hash").ilike("username", username).limit(1);
        const user = rows && rows[0];
        if (!user || !user.security_answer_hash) return res.status(400).json({ success: false, message: "Cannot reset automatically." });

        const ok = await bcrypt.compare(answer, user.security_answer_hash);
        if (!ok) return res.status(401).json({ success: false, message: "Incorrect security answer." });

        const newHash = await bcrypt.hash(newPassword, 12);
        await supabaseAdmin.from("profiles").update({ password_hash: newHash }).eq("username", user.username);
        return res.json({ success: true, message: "Password reset! You can now log in." });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Server error." });
    }
});

router.post("/logout", (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).json({ success: false, message: "Could not logout." });
        res.clearCookie("npq.sid");
        return res.json({ success: true, message: "Logged out." });
    });
});

router.get("/leaderboard", async (req, res) => {
    const { data: rows, error } = await supabaseAdmin.from("profiles").select("username, score").or("is_banned.is.null,is_banned.eq.false").order("score", { ascending: false }).limit(20);
    if (error) return res.status(500).json({ success: false, message: error.message });
    return res.json({ success: true, leaderboard: rows || [] });
});

router.post("/save-progress", async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).json({ success: false, message: "Not logged in." });
    await supabaseAdmin.from("profiles").update({
        score: Math.max(0, Math.floor(Number(req.body.score) || 0)),
        xp: Math.max(0, Math.floor(Number(req.body.xp) || 0)),
        level: Math.max(1, Math.floor(Number(req.body.level) || 1)),
        coins: Math.max(0, Math.floor(Number(req.body.coins) || 0)),
        daily_streak: Math.max(0, Math.floor(Number(req.body.daily_streak) || 0)),
        collection: Array.isArray(req.body.collection) ? req.body.collection : []
    }).eq("username", req.session.user.username);
    return res.json({ success: true, message: "Progress saved." });
});

router.get("/me", async (req, res) => {
    if (!req.session || !req.session.user) return res.json({ success: true, loggedIn: false });
    const { data: rows } = await supabaseAdmin.from("profiles").select("*").eq("username", req.session.user.username).limit(1);
    const user = rows && rows[0];
    if (!user || user.is_banned) { req.session.destroy(() => {}); return res.json({ success: true, loggedIn: false }); }
    const finalRole = user.username.toLowerCase() === OWNER_USERNAME.toLowerCase() ? "Owner" : (user.role || "Player");
    return res.json({
        success: true, loggedIn: true,
        user: {
            id: user.username, username: user.username, role: finalRole,
            age: user.age || 18, age_group: user.age_group || "Adult", status: user.status || "Online",
            score: user.score || 0, xp: user.xp || 0, level: user.level || 1, coins: user.coins || 0,
            collection: Array.isArray(user.collection) ? user.collection : [],
            achievements: Array.isArray(user.achievements) ? user.achievements : [],
            settings: {}, daily_streak: user.daily_streak || 0, accepted_terms: Boolean(user.accepted_terms)
        }
    });
});

router.delete("/account", requireAuth, async (req, res) => {
    const username = req.session.user.username;
    if (username.toLowerCase() === OWNER_USERNAME.toLowerCase()) return res.status(403).json({ success: false, message: "Owner account cannot be deleted." });
    await supabaseAdmin.from("friendships").delete().or("user_a.eq." + username + ",user_b.eq." + username);
    await supabaseAdmin.from("friend_requests").delete().or("from_username.eq." + username + ",to_username.eq." + username);
    await supabaseAdmin.from("registered_ips").delete().eq("username", username);
    await supabaseAdmin.from("profiles").delete().eq("username", username);
    req.session.destroy(() => { res.clearCookie("npq.sid"); return res.json({ success: true, message: "Account deleted." }); });
});

router.get("/admin/users", requireAdmin, async (req, res) => {
    const { data: rows, error } = await supabaseAdmin.from("profiles").select("username, age, age_group, role, status, score, level, coins, is_protected, created_at").order("created_at", { ascending: false });
    if (error) return res.status(500).json({ success: false, message: error.message });
    const rank = { Owner: 1, Admin: 2, Player: 3 };
    const users = (rows || []).map(u => ({
        ...u, id: u.username,
        role: u.username.toLowerCase() === OWNER_USERNAME.toLowerCase() ? "Owner" : (u.role || "Player")
    })).sort((a, b) => (rank[a.role] || 3) - (rank[b.role] || 3));
    return res.json({ success: true, users });
});

router.post("/admin/role", requireOwner, async (req, res) => {
    const targetUsername = String(req.body.username || "").trim();
    const newRole = String(req.body.role || "").trim();
    if (!["Player", "Admin"].includes(newRole)) return res.status(400).json({ success: false, message: "Role must be Player or Admin." });
    if (targetUsername.toLowerCase() === OWNER_USERNAME.toLowerCase()) return res.status(403).json({ success: false, message: "Cannot change Owner role." });
    await supabaseAdmin.from("profiles").update({ role: newRole }).eq("username", targetUsername);
    return res.json({ success: true, message: targetUsername + " is now " + newRole + "." });
});

router.post("/admin/protect", requireOwner, async (req, res) => {
    const targetUsername = String(req.body.username || "").trim();
    const protect = Boolean(req.body.is_protected);
    if (targetUsername.toLowerCase() === OWNER_USERNAME.toLowerCase()) return res.status(403).json({ success: false, message: "Owner is always protected." });
    const { error } = await supabaseAdmin.from("profiles").update({ is_protected: protect }).eq("username", targetUsername);
    if (error) return res.status(500).json({ success: false, message: error.message });
    return res.json({ success: true, message: protect ? targetUsername + " now has Owner Protection." : "Owner Protection removed from " + targetUsername + "." });
});

router.delete("/admin/users/:username", requireAdmin, async (req, res) => {
    const targetUsername = String(req.params.username || "").trim();
    const actorRole = req.session.user.role;
    if (targetUsername.toLowerCase() === OWNER_USERNAME.toLowerCase()) return res.status(403).json({ success: false, message: "Owner account cannot be deleted." });
    const { data: rows } = await supabaseAdmin.from("profiles").select("username, role, is_protected").eq("username", targetUsername).limit(1);
    const target = rows && rows[0];
    if (!target) return res.status(404).json({ success: false, message: "User not found." });
    if (target.role === "Admin" && actorRole !== "Owner") return res.status(403).json({ success: false, message: "Only Owner can remove an Admin." });
    if (target.is_protected && actorRole !== "Owner") return res.status(403).json({ success: false, message: "Protected user cannot be removed by Admin." });

    await supabaseAdmin.from("friendships").delete().or("user_a.eq." + target.username + ",user_b.eq." + target.username);
    await supabaseAdmin.from("friend_requests").delete().or("from_username.eq." + target.username + ",to_username.eq." + target.username);
    await supabaseAdmin.from("registered_ips").delete().eq("username", target.username);
    await supabaseAdmin.from("profiles").delete().eq("username", target.username);
    return res.json({ success: true, message: "User " + target.username + " removed." });
});

router.post("/admin/reset-password", requireOwner, async (req, res) => {
    const targetUsername = String(req.body.username || "").trim();
    const newPassword = String(req.body.newPassword || "");
    if (newPassword.length < 8 || newPassword.length > 128) return res.status(400).json({ success: false, message: "Password must be 8-128 chars." });
    if (targetUsername.toLowerCase() === OWNER_USERNAME.toLowerCase()) return res.status(403).json({ success: false, message: "Cannot reset Owner password." });
const newHash = await bcrypt.hash(newPassword, 12);
await supabaseAdmin.from("profiles").update({ password_hash: newHash }).eq("username", targetUsername);
return res.json({ success: true, message: "Password updated for " + targetUsername + "." });
});

router.post("/visit", async (req, res) => {
    try {
        const { data: row } = await supabaseAdmin.from("site_stats").select("total_visits").eq("id", "main").maybeSingle();
        const nextCount = (Number(row?.total_visits) || 0) + 1;
        await supabaseAdmin.from("site_stats").upsert({ id: "main", total_visits: nextCount, updated_at: new Date().toISOString() });
        return res.json({ success: true, total_visits: nextCount });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not record visit." });
    }
});

router.get("/visits", async (req, res) => {
    try {
        const { data: row } = await supabaseAdmin.from("site_stats").select("total_visits").eq("id", "main").maybeSingle();
        return res.json({ success: true, total_visits: Number(row?.total_visits) || 0 });
    } catch (err) {
        return res.json({ success: true, total_visits: 0 });
    }
});


router.post("/accept-terms", requireAuth, async (req, res) => {
    try {
        await supabaseAdmin.from("profiles").update({ accepted_terms: true }).eq("username", req.session.user.username);
        return res.json({ success: true, message: "Terms accepted." });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not save acceptance." });
    }
});

module.exports = router;
