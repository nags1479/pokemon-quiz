const express = require("express");
const db = require("../database/db");

const router = express.Router();

const FALLBACK_POKEMON = [
    { id: 1, name: "bulbasaur" }, { id: 4, name: "charmander" }, { id: 7, name: "squirtle" },
    { id: 25, name: "pikachu" }, { id: 39, name: "jigglypuff" }, { id: 52, name: "meowth" },
    { id: 54, name: "psyduck" }, { id: 133, name: "eevee" }, { id: 143, name: "snorlax" },
    { id: 150, name: "mewtwo" }
];

function getRarity(pokemonId, isShiny) {
    if (isShiny) return "Legendary";
    const id = Number(pokemonId);
    if ([144, 145, 146, 150, 151].includes(id)) return "Legendary";
    if (id >= 130 || [3, 6, 9, 59, 65, 68, 94, 130, 131, 134, 135, 136, 142, 143].includes(id)) return "Epic";
    if (id >= 80 || [25, 26, 38, 45, 53, 57, 78, 94].includes(id)) return "Rare";
    if (id >= 30) return "Uncommon";
    return "Common";
}

function getSpriteUrl(id, isShiny) {
    const host = "https://raw." + "githubusercontent.com";
    const path = "/PokeAPI/sprites/master/sprites/pokemon";
    return isShiny
        ? host + path + "/shiny/" + id + ".png"
        : host + path + "/other/official-artwork/" + id + ".png";
}

function getTodayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// 1. Server generates question and hides the answer inside req.session
router.get("/question", async (req, res) => {
    try {
                const isLoggedIn = Boolean(req.session && req.session.user);
        if (!isLoggedIn) {
            req.session.guestCount = (req.session.guestCount || 0) + 1;
            if (req.session.guestCount > 5) {
                return res.status(403).json({
                    success: false,
                    limitReached: true,
                    message: "Guest trial complete! Create a free account to keep playing unlimited rounds."
                });
            }
        }
        const randomId = Math.floor(Math.random() * 151) + 1;
        let correctName = "";
        let pokemonId = randomId;

        try {
            const response = await fetch(`https://pokeapi.co{randomId}`);
            const data = await response.json();
            correctName = data.name;
            pokemonId = data.id;
        } catch (e) {
            const fb = FALLBACK_POKEMON[Math.floor(Math.random() * FALLBACK_POKEMON.length)];
            correctName = fb.name;
            pokemonId = fb.id;
        }

        const isShiny = Math.random() < 0.04;
        const sprite = getSpriteUrl(pokemonId, isShiny);
        const options = [correctName];

        while (options.length < 4) {
            const wrongId = Math.floor(Math.random() * 151) + 1;
            try {
                const wr = await fetch(`https://pokeapi.co{wrongId}`);
                const wd = await wr.json();
                if (!options.includes(wd.name)) options.push(wd.name);
            } catch (e) {
                const fb = FALLBACK_POKEMON[Math.floor(Math.random() * FALLBACK_POKEMON.length)].name;
                if (!options.includes(fb)) options.push(fb);
            }
        }

        options.sort(() => Math.random() - 0.5);

        req.session.currentQuiz = {
            correctName,
            pokemonId,
            isShiny,
            sprite,
            rarity: getRarity(pokemonId, isShiny),
            answered: false
        };

                return res.json({
            success: true,
            sprite,
            options,
            guestQuestion: isLoggedIn ? null : req.session.guestCount
        });
    } catch (err) {
        console.error("Quiz question error:", err);
        return res.status(500).json({ success: false, message: "Could not load Pokémon question." });
    }
});

// 2. Server validates answer and updates SQLite progress directly
router.post("/answer", (req, res) => {
    const quiz = req.session.currentQuiz;
    if (!quiz || quiz.answered) {
        return res.status(400).json({ success: false, message: "No active question." });
    }

    quiz.answered = true;
    const choice = String(req.body.choice || "").trim().toLowerCase();
    const isCorrect = choice === quiz.correctName.toLowerCase();

    let updatedStats = null;

    if (req.session && req.session.user && isCorrect) {
        const userId = req.session.user.id;
        const progress = db.prepare("SELECT * FROM user_progress WHERE user_id = ?").get(userId);
        if (progress) {
            const newScore = (progress.score || 0) + 1;
            let newXp = (progress.xp || 0) + 10;
            let newLevel = progress.level || 1;
            if (newXp >= 100) {
                newLevel += 1;
                newXp = 0;
            }
            const collection = JSON.parse(progress.collection_json || "[]");
            collection.push({
                name: quiz.correctName,
                id: quiz.pokemonId,
                image: quiz.sprite,
                shiny: quiz.isShiny,
                rarity: quiz.rarity
            });

            db.prepare(`
                UPDATE user_progress
                SET score = ?, xp = ?, level = ?, collection_json = ?
                WHERE user_id = ?
            `).run(newScore, newXp, newLevel, JSON.stringify(collection), userId);

            updatedStats = { score: newScore, xp: newXp, level: newLevel, collection };
        }
    }

    return res.json({
        success: true,
        correct: isCorrect,
        correctName: quiz.correctName,
        pokemonId: quiz.pokemonId,
        isShiny: quiz.isShiny,
        rarity: quiz.rarity,
        sprite: quiz.sprite,
        stats: updatedStats
    });
});

// 3. Server-verified Daily Reward Claim
router.post("/daily", (req, res) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ success: false, message: "Login first to claim daily rewards." });
    }

    const userId = req.session.user.id;
    const progress = db.prepare("SELECT * FROM user_progress WHERE user_id = ?").get(userId);
    if (!progress) return res.status(404).json({ success: false, message: "Progress not found." });

    const settings = JSON.parse(progress.settings_json || "{}");
    const today = getTodayKey();
    const yesterday = getYesterdayKey();

    if (settings.lastDailyClaim === today) {
        return res.status(400).json({ success: false, message: "You already claimed today's reward." });
    }

    const newStreak = settings.lastDailyClaim === yesterday ? (progress.daily_streak || 0) + 1 : 1;
    const coinReward = 20 + (newStreak * 5);
    const xpReward = 25;

    const newCoins = (progress.coins || 0) + coinReward;
    let newXp = (progress.xp || 0) + xpReward;
    let newLevel = progress.level || 1;
    while (newXp >= 100) {
        newLevel += 1;
        newXp -= 100;
    }

    settings.lastDailyClaim = today;

    db.prepare(`
        UPDATE user_progress
        SET coins = ?, xp = ?, level = ?, daily_streak = ?, settings_json = ?
        WHERE user_id = ?
    `).run(newCoins, newXp, newLevel, newStreak, JSON.stringify(settings), userId);

    return res.json({
        success: true,
        message: `Claimed +${coinReward} coins and +${xpReward} XP!`,
        coins: newCoins,
        xp: newXp,
        level: newLevel,
        daily_streak: newStreak,
        last_daily_claim: today
    });
});

// 4. Server-verified Shop Purchase
router.post("/shop", (req, res) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ success: false, message: "Login first to use the shop." });
    }

    const item = String(req.body.item || "");
    const catalog = {
        xp30: { cost: 30, xp: 30, level: 0, msg: "Bought XP Snack. +30 XP!" },
        level1: { cost: 80, xp: 0, level: 1, msg: "Bought Rare Candy. +1 Level!" },
        xp150: { cost: 120, xp: 150, level: 0, msg: "Bought Big XP Pack. +150 XP!" }
    };

    const chosen = catalog[item];
    if (!chosen) return res.status(400).json({ success: false, message: "Unknown item." });

    const userId = req.session.user.id;
    const progress = db.prepare("SELECT * FROM user_progress WHERE user_id = ?").get(userId);
    if (!progress) return res.status(404).json({ success: false, message: "Progress not found." });

    if ((progress.coins || 0) < chosen.cost) {
        return res.status(400).json({ success: false, message: "Not enough coins." });
    }

    const newCoins = progress.coins - chosen.cost;
    let newXp = (progress.xp || 0) + chosen.xp;
    let newLevel = (progress.level || 1) + chosen.level;
    while (newXp >= 100) {
        newLevel += 1;
        newXp -= 100;
    }

    db.prepare(`
        UPDATE user_progress
        SET coins = ?, xp = ?, level = ?
        WHERE user_id = ?
    `).run(newCoins, newXp, newLevel, userId);

    return res.json({
        success: true,
        message: chosen.msg,
        coins: newCoins,
        xp: newXp,
        level: newLevel
    });
});

module.exports = router;
