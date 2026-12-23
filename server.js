const express = require("express");
const path = require("path");
const session = require("express-session");
const http = require("http");
const { Server } = require("socket.io");

require("dotenv").config();

require("./server/database/db");
const authRoutes = require("./server/routes/auth");
const gameRoutes = require("./server/routes/game");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("trust proxy", 1);

// Create HTTP server and attach Socket.IO
const server = http.createServer(app);
const io = new Server(server);

// Check Socket.IO connections
io.on("connection", (socket) => {

    socket.on("register_user", (uname) => {
        if (uname && uname !== "Guest") {
            socket.data.username = String(uname).trim();
        }
    });
    socket.on("disconnect", async () => {
        if (socket.data && socket.data.username) {
            try {
                await supabaseSessions.from("profiles")
                    .update({ status: "offline", last_active: "1970-01-01T00:00:00.000Z" })
                    .eq("username", socket.data.username);
                io.emit("presence_changed", { username: socket.data.username, online: false });
            } catch (e) {}
        }
    });

    console.log("🔌 Socket connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("🔌 Socket disconnected:", socket.id);
    });
});

app.use(express.json({ limit: "100kb" }));

const { createClient } = require("@supabase/supabase-js");
const supabaseSessions = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

class SupabaseSessionStore extends session.Store {
    async get(sid, cb) {
        try {
            const { data } = await supabaseSessions.from("app_sessions").select("sess, expired").eq("sid", sid).maybeSingle();
            if (!data) return cb(null, null);
            if (Number(data.expired) < Date.now()) return this.destroy(sid, () => cb(null, null));
            cb(null, data.sess);
        } catch (err) { cb(err); }
    }
    async set(sid, sess, cb) {
        try {
            const maxAge = sess?.cookie?.maxAge || 7 * 24 * 60 * 60 * 1000;
            await supabaseSessions.from("app_sessions").upsert({ sid, sess, expired: Date.now() + maxAge });
            if (cb) cb(null);
        } catch (err) { if (cb) cb(err); }
    }
    async destroy(sid, cb) {
        try {
            await supabaseSessions.from("app_sessions").delete().eq("sid", sid);
            if (cb) cb(null);
        } catch (err) { if (cb) cb(err); }
    }
    touch(sid, sess, cb) { this.set(sid, sess, cb); }
}

app.use(session({
    store: new SupabaseSessionStore(),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
   cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: "auto",
    maxAge: 7 * 24 * 60 * 60 * 1000
}
}));

app.use("/api/auth", authRoutes);
app.use("/api/game", gameRoutes);
const supabaseProxyRoutes = require("./server/routes/supabaseProxy");
app.use("/api/db", supabaseProxyRoutes);


app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (req, res) => {
    res.json({
        status: "OK",
        message: "Naagendra's Pokémon Quiz Server Running!"
    });
});

// Start the HTTP server
app.use((req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/socket.io")) return next();
    res.sendFile(require("path").join(__dirname, "public", "index.html"));
});
server.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
});

// Keep Supabase active (pings once every 12 hours so free project never pauses)
setInterval(async () => {
    try {
        await supabaseSessions.from("profiles").select("username").limit(1);
        console.log("💓 Supabase keep-alive ping OK");
    } catch (err) {
        console.error("Supabase keep-alive ping failed:", err.message);
    }
}, 12 * 60 * 60 * 1000);
