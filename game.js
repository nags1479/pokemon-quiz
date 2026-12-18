const express = require("express");
const { createClient } = require("@supabase/supabase-js");
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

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
    const host = "https://githubusercontent.com";
    const path = "/PokeAPI/sprites/master/sprites/pokemon";
    return isShiny
        ? host + path + "/shiny/" + id + ".png"
        : host + path + "/other/official-artwork/" + id + ".png";
}

function getTodayKey() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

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
            const response = await fetch("https://pokeapi.co" + randomId);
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
                const wr = await fetch("https://pokeapi.co" + wrongId);
                const wd = await wr.json();
                if (!options.includes(wd.name)) options.push(wd.name);
            } catch (e) {
                const fb = FALLBACK_POKEMON[Math.floor(Math.random() * FALLBACK_POKEMON.length)].name;
                if (!options.includes(fb)) options.push(fb);
            }
        }

        options.sort(() => Math.random() - 0.5);

        req.session.currentQuiz = {
            correctName, pokemonId, isShiny, sprite,
            rarity: getRarity(pokemonId, isShiny), answered: false
        };

        return res.json({
            success: true, sprite, options,
            guestQuestion: isLoggedIn ? null : req.session.guestCount
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: "Could not load Pok�mon question." });
    }
});

router.post("/answer", async (req, res) => {
    const quiz = req.session.currentQuiz;
    if (!quiz || quiz.answered) return res.status(400).json({ success: false, message: "No active question." });

    quiz.answered = true;
    const choice = String(req.body.choice || "").trim().toLowerCase();
    const isCorrect = choice === quiz.correctName.toLowerCase();
    let updatedStats = null;

    if (req.session && req.session.user && isCorrect) {
        const username = req.session.user.username;
        const { data: rows } = await supabaseAdmin.from("profiles").select("score, xp, level, collection").eq("username", username).limit(1);
        const progress = rows && rows[0];
        if (progress) {
            const newScore = (progress.score || 0) + 1;
            let newXp = (progress.xp || 0) + 10;
            let newLevel = progress.level || 1;
            if (newXp >= 100) { newLevel += 1; newXp = 0; }
            const collection = Array.isArray(progress.collection) ? [...progress.collection] : [];
            collection.push({ name: quiz.correctName, id: quiz.pokemonId, image: quiz.sprite, shiny: quiz.isShiny, rarity: quiz.rarity });

            await supabaseAdmin.from("profiles").update({ score: newScore, xp: newXp, level: newLevel, collection }).eq("username", username);
            updatedStats = { score: newScore, xp: newXp, level: newLevel, collection };
        }
    }

    return res.json({
        success: true, correct: isCorrect, correctName: quiz.correctName,
        pokemonId: quiz.pokemonId, isShiny: quiz.isShiny, rarity: quiz.rarity,
        sprite: quiz.sprite, stats: updatedStats
    });
});

router.post("/daily", async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).json({ success: false, message: "Login first." });

    const username = req.session.user.username;
    const { data: rows } = await supabaseAdmin.from("profiles").select("coins, xp, level, daily_streak, last_daily_claim").eq("username", username).limit(1);
    const progress = rows && rows[0];
    if (!progress) return res.status(404).json({ success: false, message: "Progress not found." });

    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    if (progress.last_daily_claim === today) return res.status(400).json({ success: false, message: "You already claimed today's reward." });

    const newStreak = progress.last_daily_claim === yesterday ? (progress.daily_streak || 0) + 1 : 1;
    const coinReward = 20 + (newStreak * 5);
    const newCoins = (progress.coins || 0) + coinReward;
    let newXp = (progress.xp || 0) + 25;
    let newLevel = progress.level || 1;
    while (newXp >= 100) { newLevel += 1; newXp -= 100; }

    await supabaseAdmin.from("profiles").update({ coins: newCoins, xp: newXp, level: newLevel, daily_streak: newStreak, last_daily_claim: today }).eq("username", username);
    return res.json({ success: true, message: "Claimed +" + coinReward + " coins and +25 XP!", coins: newCoins, xp: newXp, level: newLevel, daily_streak: newStreak, last_daily_claim: today });
});

router.post("/shop", async (req, res) => {
    if (!req.session || !req.session.user) return res.status(401).json({ success: false, message: "Login first." });

    const item = String(req.body.item || "");
    const catalog = {
        xp30: { cost: 30, xp: 30, level: 0, msg: "Bought XP Snack. +30 XP!" },
        level1: { cost: 80, xp: 0, level: 1, msg: "Bought Rare Candy. +1 Level!" },
        xp150: { cost: 120, xp: 150, level: 0, msg: "Bought Big XP Pack. +150 XP!" }
    };
    const chosen = catalog[item];
    if (!chosen) return res.status(400).json({ success: false, message: "Unknown item." });

    const username = req.session.user.username;
    const { data: rows } = await supabaseAdmin.from("profiles").select("coins, xp, level").eq("username", username).limit(1);
    const progress = rows && rows[0];
    if (!progress) return res.status(404).json({ success: false, message: "Progress not found." });
    if ((progress.coins || 0) < chosen.cost) return res.status(400).json({ success: false, message: "Not enough coins." });

    const newCoins = progress.coins - chosen.cost;
    let newXp = (progress.xp || 0) + chosen.xp;
    let newLevel = (progress.level || 1) + chosen.level;
    while (newXp >= 100) { newLevel += 1; newXp -= 100; }

    await supabaseAdmin.from("profiles").update({ coins: newCoins, xp: newXp, level: newLevel }).eq("username", username);
    return res.json({ success: true, message: chosen.msg, coins: newCoins, xp: newXp, level: newLevel });
});

module.exports = router;
