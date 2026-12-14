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

app.use(session({
    name: "npq.sid",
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
