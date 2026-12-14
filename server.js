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
    console.log("🔌 Socket connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("🔌 Socket disconnected:", socket.id);
    });
});

app.use(express.json({ limit: "100kb" }));

const db = require("./server/database/db");



class SQLiteSessionStore extends session.Store {

    constructor() {
        super();
        db.exec("CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expired INTEGER NOT NULL);");
    }
    get(sid, cb) {
        try {
            const row = db.prepare("SELECT sess, expired FROM sessions WHERE sid = ?").get(sid);
            if (!row) return cb(null, null);
            if (row.expired < Date.now()) {
                this.destroy(sid, () => cb(null, null));
                return;
            }
            cb(null, JSON.parse(row.sess));
        } catch (err) { cb(err); }
    }
    set(sid, sess, cb) {
        try {
            const maxAge = sess?.cookie?.maxAge || 7 * 24 * 60 * 60 * 1000;
            const expired = Date.now() + maxAge;
            db.prepare("INSERT OR REPLACE INTO sessions (sid, sess, expired) VALUES (?, ?, ?)")
              .run(sid, JSON.stringify(sess), expired);
            if (cb) cb(null);
        } catch (err) { if (cb) cb(err); }
    }
    destroy(sid, cb) {
        try {
            db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
            if (cb) cb(null);
        } catch (err) { if (cb) cb(err); }
    }
    touch(sid, sess, cb) {
        this.set(sid, sess, cb);
    }
}

app.use(session({
    name: "npq.sid",
    store: new SQLiteSessionStore(),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: "auto",
        maxAge: 1000 * 60 * 60 * 24 * 7 // 7 days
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
server.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
});
