const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../database/db");
const { requireAuth, requireAdmin, requireOwner } = require("../middleware/authMiddleware");
const { deriveKey } = require("altcha-lib/algorithms/pbkdf2");
const { createClient } = require("@supabase/supabase-js");
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const { createChallenge, verifySolution } = require("altcha-lib");
const ALTCHA_HMAC_KEY = process.env.ALTCHA_HMAC_KEY || "pokemon_quiz_fallback_hmac_key_123";

const router = express.Router();

const OWNER_USERNAME = "nags1479";
// Simple in-memory rate limiter to block login & registration bots
const rateLimitStore = new Map();

function rateLimit(keyPrefix, maxAttempts, windowMs) {
    return (req, res, next) => {
        const ip = req.ip || req.connection.remoteAddress || "unknown";
        const key = `${keyPrefix}:${ip}`;
        const now = Date.now();
        const record = rateLimitStore.get(key);

        if (!record || now > record.resetTime) {
            rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
            return next();
        }

        if (record.count >= maxAttempts) {
            const minutesLeft = Math.ceil((record.resetTime - now) / 60000);
            return res.status(429).json({
                success: false,
                message: `Too many attempts. Please try again in ${minutesLeft} minute(s).`
            });
        }

        record.count += 1;
        next();
    };
}

const registerLimiter = rateLimit("register", 5, 60 * 60 * 1000); // Max 5 signups per hour per IP
const loginLimiter = rateLimit("login", 10, 15 * 60 * 1000);      // Max 10 login tries per 15 mins per IP

router.get("/altcha-challenge", async (req, res) => {
    try {
        const challenge = await createChallenge({
            algorithm: "PBKDF2/SHA-256",
            cost: 50000,
            deriveKey,
            hmacSignatureSecret: ALTCHA_HMAC_KEY
        });
        return res.json(challenge);
    } catch (err) {
        console.error("ALTCHA challenge error:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

router.post("/register", async (req, res) => {
    try {
            // Block creating more than 1 account from the same IP address
    const fs = require("fs");
    const path = require("path");
    const ipLogFile = path.join(__dirname, "../database/registered_ips.json");
    const rawIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

    let registeredIps = {};
    try {
        if (fs.existsSync(ipLogFile)) {
            registeredIps = JSON.parse(fs.readFileSync(ipLogFile, "utf8") || "{}");
        }
    } catch (e) { registeredIps = {}; }

    if (rawIp && registeredIps[rawIp]) {
        return res.status(403).json({
            success: false,
            message: `An account (${registeredIps[rawIp]}) has already been created from this IP address.`
        });
    }
        const username = String(req.body.username || "").trim();
        const password = String(req.body.password || "");
        const age = Number(req.body.age);
        const altchaPayload = req.body.altcha;
if (!altchaPayload) {
    return res.status(400).json({
        success: false,
        message: "Please complete the 'I'm not a robot' check."
    });
}
        const decodedAltcha = JSON.parse(Buffer.from(altchaPayload, "base64").toString("utf8"));
        const verification = await verifySolution({
            challenge: decodedAltcha.challenge,
            solution: decodedAltcha.solution,
            deriveKey,
            hmacSignatureSecret: ALTCHA_HMAC_KEY
        });
        if (!verification || !verification.verified) {
            return res.status(400).json({
                success: false,
                message: "Robot verification failed. Please try again."
            });
        }
        // Username validation
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
            return res.status(400).json({
                success: false,
                message: "Username must be 3-20 characters and use only letters, numbers, or underscores."
            });
        }

        // Password validation
        if (password.length < 8 || password.length > 128) {
            return res.status(400).json({
                success: false,
                message: "Password must be between 8 and 128 characters."
            });
        }

        // Age validation
        if (!Number.isInteger(age) || age < 5 || age > 120) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid age."
            });
        }

        if (username.toLowerCase() === "guest") {
            return res.status(400).json({
                success: false,
                message: "Guest cannot be used as a username."
            });
        }

        if (username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
            return res.status(403).json({
                success: false,
                message: "That username is reserved."
            });
        }

        const existing = db
            .prepare("SELECT id FROM users WHERE username = ?")
            .get(username);

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "Username already exists."
            });
        }

        

        const securityQuestion = String(req.body.securityQuestion || "").trim();
        const securityAnswer = String(req.body.securityAnswer || "").trim();
        if (securityQuestion.length < 5) return res.status(400).json({ success: false, message: "Enter a recovery question (5+ chars)." });
        if (securityAnswer.length < 3) return res.status(400).json({ success: false, message: "Enter a secret answer (3+ chars)." });
        const passwordHash = await bcrypt.hash(password, 12);
        const securityAnswerHash = await bcrypt.hash(securityAnswer.toLowerCase(), 10);
        const ageGroup = age < 18 ? "Child" : "Adult";
        const result = db.prepare("INSERT INTO users (username,password_hash,age,age_group,role,status,security_question,security_answer_hash) VALUES (?, ?, ?, ?, 'Player', 'Online', ?, ?)").run(username, passwordHash, age, ageGroup, securityQuestion, securityAnswerHash);

        db.prepare(`
            INSERT INTO user_progress (user_id)
            VALUES (?)
        `).run(result.lastInsertRowid);

        if (rawIp) {
    registeredIps[rawIp] = username;
    try { fs.writeFileSync(ipLogFile, JSON.stringify(registeredIps, null, 2)); } catch (e) {}
}

        return res.json({
            success: true,
            message: "Account created successfully."

        });

    } catch (err) {
        console.error(err);

        return res.status(500).json({
            success: false,
            message: "Internal server error."
        });
    }
});

router.post("/login", async (req, res) => {
    try {
        const username = String(req.body.username || "").trim();
        const password = String(req.body.password || "");

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Please enter your username and password."
            });
        }

        const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        const passwordCorrect = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }
        const progress = db.prepare(`
    SELECT *
    FROM user_progress
    WHERE user_id = ?
`).get(user.id);

req.session.regenerate((regenErr) => {
    if (regenErr) {
        return res.status(500).json({ success: false, message: "Session error." });
    }
    req.session.user = {
        id: user.id,
        username: user.username,
        role: user.role
    };
    
});

                req.session.user = {
            id: user.id,
            username: user.username,
            role: user.role
        };

        req.session.save(() => {
            return res.json({
                success: true,
                message: "Login successful.",
                user: {
                    id: user.id,
                    username: user.username,
                    role: user.role,
                    age: user.age,
                    age_group: user.age_group,
                    status: user.status,
                    score: progress ? progress.score : 0,
                    xp: progress ? progress.xp : 0,
                    level: progress ? progress.level : 1,
                    coins: progress ? progress.coins : 0,
                    collection: progress ? JSON.parse(progress.collection_json) : [],
                    achievements: progress ? JSON.parse(progress.achievements_json) : [],
                    settings: progress ? JSON.parse(progress.settings_json) : {},
                    daily_streak: progress ? progress.daily_streak : 0
                }
            });
        });

    } catch (err) {

        console.error(err);

        return res.status(500).json({
            success: false,
            message: "Internal server error."
        });
    }
});

const recoveryAttempts = new Map();

router.post("/recovery-question", (req, res) => {
    const username = String(req.body.username || "").trim();
    if (!username) return res.status(400).json({ success: false, message: "Enter your username first." });

    const user = db.prepare("SELECT username, security_question FROM users WHERE username = ?").get(username);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    if (!user.security_question) {
        return res.status(400).json({ success: false, message: "No security question set on this account. Ask the Owner to reset your password." });
    }
    return res.json({ success: true, username: user.username, question: user.security_question });
});

router.post("/reset-password", async (req, res) => {
    try {
        const ip = req.ip || "unknown";
        const now = Date.now();
        const attempts = (recoveryAttempts.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
        if (attempts.length >= 5) {
            return res.status(429).json({ success: false, message: "Too many reset attempts. Try again in 1 hour." });
        }
        attempts.push(now);
        recoveryAttempts.set(ip, attempts);

        const username = String(req.body.username || "").trim();
        const answer = String(req.body.securityAnswer || "").trim().toLowerCase();
        const newPassword = String(req.body.newPassword || "");

        if (!username || !answer || newPassword.length < 10) {
            return res.status(400).json({ success: false, message: "Fill in all fields (new password must be at least 10 characters)." });
        }

        const user = db.prepare("SELECT id, username, security_answer_hash FROM users WHERE username = ?").get(username);
        if (!user || !user.security_answer_hash) {
            return res.status(400).json({ success: false, message: "Cannot reset this account automatically." });
        }

        const ok = await bcrypt.compare(answer, user.security_answer_hash);
        if (!ok) {
            return res.status(401).json({ success: false, message: "Incorrect security answer." });
        }

        const newHash = await bcrypt.hash(newPassword, 10);
        db.prepare("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(newHash, user.id);

        return res.json({ success: true, message: "Password reset! You can now log in with your new password." });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Server error resetting password." });
    }
});

router.post("/logout", (req, res) => {

    req.session.destroy((err) => {

        if (err) {
            return res.status(500).json({
                success: false,
                message: "Could not logout."
            });
        }

        res.clearCookie("connect.sid");

        return res.json({
            success: true,
            message: "Logged out successfully."
        });

    });

});
async function fetchMyProfile(){
    try {
        const response = await fetch("/api/auth/me");
        if (!response.ok) return null;
        const result = await response.json();
        if (!result.success || !result.loggedIn || !result.user) return null;
        currentUser = result.user.username;
        localStorage.setItem("currentPokemonUser", currentUser);
        return result.user;
    } catch (err) {
        console.error("fetchMyProfile error:", err);
        return null;
    }
}


router.get("/leaderboard", (req, res) => {
    try {
        const rows = db.prepare(`
            SELECT
                users.username,
                user_progress.score
            FROM users
            INNER JOIN user_progress
                ON users.id = user_progress.user_id
            ORDER BY user_progress.score DESC
            LIMIT 20
        `).all();

        return res.json({
            success: true,
            leaderboard: rows
        });

    } catch (err) {
        console.error("Leaderboard error:", err);

        return res.status(500).json({
            success: false,
            message: "Could not load leaderboard."
        });
    }
});
router.post("/save-progress", (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: "Not logged in."
        });
    }

    try {
        const userId = req.session.user.id;
        const score = Math.max(0, Math.floor(Number(req.body.score) || 0));
        const xp = Math.max(0, Math.floor(Number(req.body.xp) || 0));
        const level = Math.max(1, Math.floor(Number(req.body.level) || 1));
        const coins = Math.max(0, Math.floor(Number(req.body.coins) || 0));
        const dailyStreak = Math.max(0, Math.floor(Number(req.body.daily_streak) || 0));
        const collectionJson = JSON.stringify(Array.isArray(req.body.collection) ? req.body.collection : []);

        db.prepare(`
            UPDATE user_progress
            SET score = ?,
                xp = ?,
                level = ?,
                coins = ?,
                daily_streak = ?,
                collection_json = ?
            WHERE user_id = ?
        `).run(score, xp, level, coins, dailyStreak, collectionJson, userId);

        db.prepare(`
            UPDATE users
            SET updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(userId);

        return res.json({
            success: true,
            message: "Progress saved."
        });
    } catch (err) {
        console.error("Save progress error:", err);
        return res.status(500).json({
            success: false,
            message: "Could not save progress."
        });
    }
});

router.get("/me", (req, res) => {
    if (!req.session || !req.session.user) {
        return res.json({ success: true, loggedIn: false });
    }
    try {
        const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.user.id);
        if (!user) {
            req.session.destroy(() => {});
           return res.json({ success: true, loggedIn: false });
        }
        const progress = db.prepare("SELECT * FROM user_progress WHERE user_id = ?").get(user.id);
        return res.json({
            success: true,
            loggedIn: true,
            user: {
                id: user.id, username: user.username, role: user.role, age: user.age,
                age_group: user.age_group, status: user.status,
                score: progress ? progress.score : 0, xp: progress ? progress.xp : 0,
                level: progress ? progress.level : 1, coins: progress ? progress.coins : 0,
                collection: progress ? JSON.parse(progress.collection_json) : [],
                achievements: progress ? JSON.parse(progress.achievements_json) : [],
                settings: progress ? JSON.parse(progress.settings_json) : {},
                daily_streak: progress ? progress.daily_streak : 0
            }
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Server error." });
    }
});

router.delete("/account", requireAuth, (req, res) => {
    try {
        const userId = req.session.user.id;
        const user = db.prepare("SELECT username, role FROM users WHERE id = ?").get(userId);
        if (!user) return res.status(404).json({ success: false, message: "Account not found." });
        if (user.role === "Owner" || user.username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
            return res.status(403).json({ success: false, message: "Owner account cannot be deleted." });
        }
        db.prepare("DELETE FROM users WHERE id = ?").run(userId);
        req.session.destroy(() => {
            res.clearCookie("connect.sid");
            return res.json({ success: true, message: "Account deleted." });
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not delete account." });
    }
});

router.get("/admin/users", requireAdmin, (req, res) => {
    try {
        const users = db.prepare(`
            SELECT u.id, u.username, u.age, u.age_group, u.role, u.status, u.created_at, p.score, p.level, p.coins
            FROM users u LEFT JOIN user_progress p ON u.id = p.user_id
            ORDER BY CASE u.role WHEN 'Owner' THEN 1 WHEN 'Admin' THEN 2 ELSE 3 END, u.created_at DESC
        `).all();
        return res.json({ success: true, users });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not load users." });
    }
});

router.post("/admin/role", requireOwner, (req, res) => {
    try {
        const targetUsername = String(req.body.username || "").trim();
        const newRole = String(req.body.role || "").trim();
        if (!["Player", "Admin"].includes(newRole)) {
            return res.status(400).json({ success: false, message: "Role must be Player or Admin." });
        }
        const target = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get(targetUsername);
        if (!target) return res.status(404).json({ success: false, message: "User not found." });
        if (target.role === "Owner" || target.username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
            return res.status(403).json({ success: false, message: "Cannot change Owner role." });
        }
        db.prepare("UPDATE users SET role = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(newRole, target.id);
        return res.json({ success: true, message: `${target.username} is now ${newRole}.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not update role." });
    }
});

router.post("/admin/protect", requireOwner, async (req, res) => {
    try {
        const targetUsername = String(req.body.username || "").trim();
        const protect = Boolean(req.body.is_protected);
        const target = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get(targetUsername);
        if (!target) return res.status(404).json({ success: false, message: "User not found." });
        if (target.role === "Owner" || target.username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
            return res.status(403).json({ success: false, message: "Owner is always protected." });
        }
        const { error } = await supabaseAdmin.from("profiles").update({ is_protected: protect }).eq("username", target.username);
        if (error) return res.status(500).json({ success: false, message: error.message });
        return res.json({
            success: true,
            message: protect ? `${target.username} now has Owner Protection.` : `Owner Protection removed from ${target.username}.`
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not update protection." });
    }
});

router.delete("/admin/users/:username", requireAdmin, async (req, res) => {
    try {
        const targetUsername = String(req.params.username || "").trim();
        const actorRole = req.session.user.role;
        const target = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get(targetUsername);
        if (!target) return res.status(404).json({ success: false, message: "User not found." });
        if (target.role === "Owner" || target.username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
            return res.status(403).json({ success: false, message: "Owner account cannot be deleted." });
        }
        if (target.role === "Admin" && actorRole !== "Owner") {
                    if (actorRole !== "Owner") {
            const { data: sbTarget } = await supabaseAdmin.from("profiles").select("is_protected").eq("username", target.username).maybeSingle();
            if (sbTarget && sbTarget.is_protected) {
                return res.status(403).json({ success: false, message: "This user has Owner Protection and cannot be removed by an Admin." });
            }
        }

        
            return res.status(403).json({ success: false, message: "Only the Owner can remove an Admin." });
        }

        await supabaseAdmin.from("friendships").delete().or(`user_a.eq.${target.username},user_b.eq.${target.username}`);
await supabaseAdmin.from("friend_requests").delete().or(`from_username.eq.${target.username},to_username.eq.${target.username}`);
await supabaseAdmin.from("profiles").delete().eq("username", target.username);
        db.prepare("DELETE FROM users WHERE id = ?").run(target.id);
        return res.json({ success: true, message: `User ${target.username} has been removed.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not delete user." });
    }
});

router.post("/admin/reset-password", requireOwner, async (req, res) => {
    try {
        const targetUsername = String(req.body.username || "").trim();
        const newPassword = String(req.body.newPassword || "");

        if (newPassword.length < 8 || newPassword.length > 128) {
            return res.status(400).json({ success: false, message: "New password must be 8-128 characters." });
        }

        const target = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get(targetUsername);
        if (!target) {
            return res.status(404).json({ success: false, message: "User not found." });
        }

        if (target.role === "Owner" || target.username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
            return res.status(403).json({ success: false, message: "Cannot reset Owner password from here." });
        }

        const newHash = await bcrypt.hash(newPassword, 12);
        db.prepare("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(newHash, target.id);

        return res.json({ success: true, message: `Password updated for ${target.username}.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not reset password." });
    }
});

module.exports = router;