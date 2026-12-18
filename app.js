// ===== Supabase setup =====
const SUPABASE_URL = "https://tmczxczthqwmvtflkumx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_W5pPa_efxFIPYiBxWhP6Gw_bCoNAlhh";

const socket = io();
var db = null;

function showAccountMsg(text){

    document.getElementById("accountMsg").innerText = text;

}

// ===== Owner protection settings =====
const OWNER_USERNAME = "nags1479";

function isOwnerAccount(username){
return String(username || "").toLowerCase() === OWNER_USERNAME.toLowerCase();
}

function getAccountRole(){
let acc = getCurrentAccount && getCurrentAccount();
if(isOwnerAccount(currentUser)) return "Owner";
if(acc && acc.role) return acc.role;
return "Player";
}

function getDisplayNameWithRole(){
let name = getDisplayName ? getDisplayName() : (currentUser || "Guest");
if(isOwnerAccount(name)) return name + " (Owner)";
let role = getAccountRole();
return role && role !== "Player" ? name + " (" + role + ")" : name;
}

if(window.supabase && window.supabase.createClient){
db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

db = {
    from(table) {
        const state = { table, action: "select", payload: null, options: {}, filters: [] };
        const builder = {
            select(columns = "*", selectOpts = {}) {
                if (state.action === "insert") { state.options.selectAfter = true; }
                else { state.action = "select"; state.options.columns = columns; state.options.selectOpts = selectOpts; }
                return builder;
            },
            insert(payload) { state.action = "insert"; state.payload = payload; return builder; },
            upsert(payload, upsertOpts = {}) { state.action = "upsert"; state.payload = payload; state.options.upsertOpts = upsertOpts; return builder; },
            update(payload) { state.action = "update"; state.payload = payload; return builder; },
            delete() { state.action = "delete"; return builder; },
            eq(col, val) { state.filters.push({ op: "eq", col, val }); return builder; },
            neq(col, val) { state.filters.push({ op: "neq", col, val }); return builder; },
            ilike(col, val) { state.filters.push({ op: "ilike", col, val }); return builder; },
           like(col, val) { state.filters.push({ op: "like", col, val }); return builder; },
            lte(col, val) { state.filters.push({ op: "lte", col, val }); return builder; },
             gt(col, val) { state.filters.push({ op: "gt", col, val }); return builder; },
            limit(val) { state.filters.push({ op: "limit", val }); return builder; },

            lt(col, val) { state.filters.push({ op: "lt", col, val }); return builder; },
            gte(col, val) { state.filters.push({ op: "gte", col, val }); return builder; },
            in(col, val) { state.filters.push({ op: "in", col, val }); return builder; },
            or(val) { state.filters.push({ op: "or", val }); return builder; },
            contains(col, val) { state.filters.push({ op: "contains", col, val }); return builder; },
            not(col, subOp, val) { state.filters.push({ op: "not", col, subOp, val }); return builder; },
            order(col, val) { state.filters.push({ op: "order", col, val }); return builder; },
            single() { state.options.single = true; return builder; },
            maybeSingle() { state.options.maybeSingle = true; return builder; },
            then(resolve, reject) {
                return fetch("/api/db/query", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify(state)
                }).then(r => r.json()).then(resolve, reject);
            }
        };
        return builder;
    }
};

}else{
console.error("Supabase library did not load. Check internet or CDN script.");
}


if(localStorage.getItem("pokemonQuizCleanAgeResetDone") !== "yes"){
localStorage.removeItem("pokemonAccounts");
localStorage.removeItem("currentPokemonUser");
localStorage.removeItem("pokemonPrivateChats");
localStorage.removeItem("pokemonGroupChats");
localStorage.removeItem("activeChatFriend");
localStorage.removeItem("activeGroupId");
localStorage.removeItem("activeChatMode");
localStorage.removeItem("players");
localStorage.removeItem("score");
localStorage.removeItem("xp");
localStorage.removeItem("level");
localStorage.removeItem("collection");
localStorage.setItem("pokemonQuizCleanAgeResetDone","yes");
}

if(localStorage.getItem("pokemonQuizFreshResetDone") !== "yes"){
localStorage.removeItem("pokemonAccounts");
localStorage.removeItem("currentPokemonUser");
localStorage.removeItem("pokemonPrivateChats");
localStorage.removeItem("pokemonGroupChats");
localStorage.removeItem("activeGroupId");
localStorage.removeItem("activeChatMode");
localStorage.removeItem("activeChatFriend");
localStorage.removeItem("players");
localStorage.removeItem("score");
localStorage.removeItem("xp");
localStorage.removeItem("level");
localStorage.removeItem("collection");
localStorage.setItem("pokemonQuizFreshResetDone","yes");
}
let correctName = "";
let currentSprite = "";
let currentIsShiny = false;
let currentPokemonId = null;
let answered = false;

let currentUser = localStorage.getItem("currentPokemonUser") || "Guest";
let myProfile = null; // cached Supabase profile row for the logged-in user
let activeChatFriend = localStorage.getItem("activeChatFriend") || "";
let activeGroupId = localStorage.getItem("activeGroupId") || "";
let activeChatMode = localStorage.getItem("activeChatMode") || "private";
let chatRefreshInterval = null;

let score = 0;
let xp = 0;
let level = 1;
let collection = [];
let coins = 0;
let dailyStreak = 0;
let lastDailyClaim = null;

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const xpfillEl = document.getElementById("xpfill");
const coinCountEl = document.getElementById("coinCount");
const streakCountEl = document.getElementById("streakCount");
const nextBtn = document.getElementById("nextBtn");

function getDisplayName(){
return currentUser || "Guest";
}

function getAgeGroup(age){
return Number(age) < 18 ? "Child" : "Adult";
}

function createProfileId(){
if(window.crypto && crypto.randomUUID){
return crypto.randomUUID();
}

return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(c){
let r = Math.random() * 16 | 0;
let v = c === "x" ? r : (r & 0x3 | 0x8);
return v.toString(16);
});
}

function autoDetectDevice(){
return window.innerWidth <= 850 ? "mobile" : "pc";
}

function getActiveDeviceMode(){
let forced = localStorage.getItem("deviceSetting") || "auto";

if(forced === "mobile" || forced === "pc"){
return forced;
}

let acc = getCurrentAccount();

if(acc && acc.device && acc.device !== "auto"){
return acc.device;
}

return autoDetectDevice();
}

function applyDeviceLayout(){
let mode = getActiveDeviceMode();

document.body.classList.remove("mobileMode","pcMode");

if(mode === "mobile"){
document.body.classList.add("mobileMode");
}else{
document.body.classList.add("pcMode");
}
}

function detectDeviceMode(){
applyDeviceLayout();
}


async function ensureLoggedInProfile(){
  if (initialAuthChecked && currentUser === "Guest") return null;
    if (myProfile && currentUser !== "Guest") {
        return getCurrentAccount();
    }

    let profile = await fetchMyProfile();
    if (profile) {
        currentUser = profile.username;
        myProfile = profile;
        myProfile.ageGroup = profile.age_group;
        return getCurrentAccount();
    }

    currentUser = "Guest";
    localStorage.removeItem("currentPokemonUser");
    myProfile = null;
    return null;
}


function getCurrentAccount(){
if(currentUser !== "Guest" && myProfile){
// Provide compatibility aliases for old camelCase field names
myProfile.ageGroup = myProfile.age_group;
myProfile.friends = myProfile.friends || [];
myProfile.friendRequests = myProfile.friendRequests || [];
return myProfile;
}
return null;
}


function getGuestData(){
return {
score:Number(localStorage.getItem("score") || 0),
xp:Number(localStorage.getItem("xp") || 0),
level:Number(localStorage.getItem("level") || 1),
collection:JSON.parse(localStorage.getItem("collection") || "[]"),
coins:Number(localStorage.getItem("coins") || 0),
dailyStreak:Number(localStorage.getItem("dailyStreak") || 0),
lastDailyClaim:localStorage.getItem("lastDailyClaim") || null
};
}

async function syncProfileToSupabase(profile) {
    if (!db || !profile || !profile.username || profile.username === "Guest") return;
    try {
        await db.from("profiles").upsert({
            username: profile.username,
            age: Number(profile.age) || 18,
            age_group: profile.age_group || (Number(profile.age) < 18 ? "Child" : "Adult"),
            score: Number(profile.score) || 0,
            xp: Number(profile.xp) || 0,
            level: Number(profile.level) || 1,
            coins: Number(profile.coins) || 0,
            collection: Array.isArray(profile.collection) ? profile.collection : [],
            last_active: new Date().toISOString()
        }, { onConflict: "username" });
    } catch (err) {
        console.warn("Supabase chat profile sync note:", err.message);
    }
}

let initialAuthChecked = false;

async function fetchMyProfile(){
    if (initialAuthChecked && currentUser === "Guest") return null;
    initialAuthChecked = true;

    try {
        const response = await fetch("/api/auth/me", { credentials: "include" });
        if (!response.ok) return null;
        const result = await response.json();
        if (!result.success || !result.loggedIn || !result.user) return null;
        currentUser = result.user.username;
        localStorage.setItem("currentPokemonUser", currentUser);
        await syncProfileToSupabase(result.user);
        return result.user;
    } catch (err) {
        return null;
    }
}


async function loadGameData(){
if(true){
let profile = await fetchMyProfile();

if(profile){
myProfile = profile;
score = profile.score || 0;
xp = profile.xp || 0;
level = profile.level || 1;
collection = profile.collection || [];
coins = profile.coins || 0;
dailyStreak = profile.daily_streak || 0;
lastDailyClaim = profile.last_daily_claim || null;
}else{
// Profile not found (e.g. session lost) - fall back to Guest
currentUser = "Guest";
localStorage.removeItem("currentPokemonUser");
myProfile = null;
}
}

if(currentUser === "Guest"){
let guest = getGuestData();
score = guest.score;
xp = guest.xp;
level = guest.level;
collection = guest.collection;
coins = guest.coins;
dailyStreak = guest.dailyStreak;
lastDailyClaim = guest.lastDailyClaim;
myProfile = null;
}

collection = collection.filter(p => p && p.name);

scoreEl.innerText = score;
levelEl.innerText = level;
xpfillEl.style.width = xp + "%";
if(coinCountEl) coinCountEl.innerText = coins;
if(streakCountEl) streakCountEl.innerText = dailyStreak;

updateAccountName();
applyDeviceLayout();
updateCollection();
updateLeaderboard();
updateFriendsPage();
updateGroupsPage();
checkAchievements();
updateAchievementsPage();
updateNotificationBadges();
}

function formatLastSeen(time){
if(!time) return "Never";

let date = new Date(time);
return date.toLocaleString();
}

async function saveGameData() {
    if (currentUser !== "Guest" && myProfile) {
        myProfile.score = score;
        myProfile.xp = xp;
        myProfile.level = level;
        myProfile.collection = collection;
        myProfile.coins = coins;
        myProfile.daily_streak = dailyStreak;
        myProfile.last_daily_claim = lastDailyClaim;

        try {
            const response = await fetch("/api/auth/save-progress", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    score: score,
                    xp: xp,
                    level: level,
                    coins: coins,
                    daily_streak: dailyStreak,
                    collection: collection
                })
            });

            const result = await response.json();
            if (!response.ok || !result.success) {
                console.error("saveGameData error:", result.message);
            }
        } catch (error) {
            console.error("saveGameData network error:", error);
        }

        updateLeaderboard();
        syncProfileToSupabase(myProfile);
    } else {
        localStorage.setItem("score", score);
        localStorage.setItem("xp", xp);
        localStorage.setItem("level", level);
        localStorage.setItem("collection", JSON.stringify(collection));
        localStorage.setItem("coins", coins);
        localStorage.setItem("dailyStreak", dailyStreak);
        if (lastDailyClaim) localStorage.setItem("lastDailyClaim", lastDailyClaim);
    }
}

function toggleTheme(){
document.body.classList.toggle("dark");
localStorage.setItem("theme",document.body.classList.contains("dark") ? "dark" : "light");
}

if(localStorage.getItem("theme") === "dark"){
document.body.classList.add("dark");
}

function saveDeviceSetting(){
localStorage.setItem("deviceSetting",document.getElementById("deviceSetting").value);
detectDeviceMode();
}

if(localStorage.getItem("deviceSetting")){
document.getElementById("deviceSetting").value = localStorage.getItem("deviceSetting");
}

async function createAccount(){
let username = document.getElementById("newUsername").value.trim();
let age = Number(document.getElementById("newAge").value);
let password = document.getElementById("newPassword").value.trim();
let deviceChoice = document.getElementById("newDevice").value;
let device = deviceChoice === "auto" ? autoDetectDevice() : deviceChoice;

if(username === "" || password === ""){
showAccountMsg("Enter username and password.");
return;
}

if(username.length < 3 || username.length > 16){
showAccountMsg("Username must be between 3 and 16 characters.");
return;
}

if(!/^[a-zA-Z0-9_]+$/.test(username)){
showAccountMsg("Username can only contain letters, numbers, and underscores (no spaces or symbols).");
return;
}

if(censorMessage(username).includes("*")){
showAccountMsg("That username is not allowed. Please choose a different one.");
return;
}

if(password.length < 10){
showAccountMsg("Password must be at least 10 characters long.");
return;
}

if(age < 10 || age > 99 || !Number.isInteger(age)){
showAccountMsg("Age must be a two-digit number (10-99).");
return;
}

if(username.toLowerCase() === "guest"){
showAccountMsg("You cannot use Guest as a username.");
return;
}

const altchaWidget = document.getElementById("signupAltcha");
const altchaInput = altchaWidget ? altchaWidget.querySelector('input[name="altcha"]') : null;
const altcha = altchaInput ? altchaInput.value : "";

if (!altcha) {
    showAccountMsg("Please check the 'I'm not a robot' box first.");
    return;
}

showAccountMsg("Creating account...");

try {
    const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, age, altcha })
    });

    const result = await response.json();
    if (altchaWidget && typeof altchaWidget.reset === "function") altchaWidget.reset();

    if(!result.success){
        showAccountMsg(result.message || "Could not create account.");
        return;
    }

    showAccountMsg(result.message);

}catch(err){

    console.error("Registration error:", err);

    showAccountMsg("Unable to reach the server.");

    return;
}

document.getElementById("newUsername").value = "";
document.getElementById("newAge").value = "";
document.getElementById("newPassword").value = "";
}

async function updateMyHeartbeat() {
    if (!db || !currentUser || currentUser === "Guest") return;
    try {
        await db
            .from("profiles")
            .update({ last_active: new Date().toISOString() })
            .eq("username", currentUser);
    } catch (err) {
        // Ignore transient network hiccups
    }
}

async function setMyOfflineStatus(){

    if(!db) return;

    if(currentUser !== "Guest"){

        await db
        .from("profiles")
        .update({ last_active: null })
        .eq("username", currentUser);

    }

}

async function deleteCurrentAccount(){
    let me = getCurrentAccount();

    if(!me){
        showAccountMsg("Guest account cannot be deleted.");
        return;
    }

    let usernameToDelete = currentUser;

    if(isOwnerAccount(usernameToDelete) || getAccountRole() === "Owner"){
        showAccountMsg("Owner account is protected. You cannot delete " + OWNER_USERNAME + ".");
        return;
    }

    let confirmDelete = confirm("Are you sure you want to delete account: " + usernameToDelete + "? This cannot be undone.");
    if(!confirmDelete) return;

    showAccountMsg("Deleting account...");

    try {
        const response = await fetch("/api/auth/account", { method: "DELETE" });
        const result = await response.json();
        if (!response.ok || !result.success) {
            showAccountMsg(result.message || "Error deleting account.");
            return;
        }
    } catch (err) {
        showAccountMsg("Could not reach server to delete account.");
        return;
    }

    // Clean up any leftover Supabase chat groups if connected
    if (db) {
        try {
            let { data: memberGroups } = await db
                .from("groups")
                .select("id, admin, members")
                .contains("members", JSON.stringify([usernameToDelete]));

            for (let group of (memberGroups || [])) {
                let newMembers = group.members.filter(m => m !== usernameToDelete);
                if (group.admin === usernameToDelete) {
                    if (newMembers.length > 0) {
                        await db.from("groups").update({ members: newMembers, admin: newMembers[0] }).eq("id", group.id);
                    } else {
                        await db.from("groups").delete().eq("id", group.id);
                    }
                } else {
                    await db.from("groups").update({ members: newMembers }).eq("id", group.id);
                }
            }
        } catch (e) {}
    }

    currentUser = "Guest";
    myProfile = null;
    activeChatFriend = "";
    activeGroupId = "";
    activeChatMode = "private";

    localStorage.removeItem("currentPokemonUser");
    localStorage.removeItem("activeChatFriend");
    localStorage.removeItem("activeGroupId");
    localStorage.removeItem("activeChatMode");

    await loadGameData();
    showAccounts();
    showAccountMsg("Account deleted. You are now Guest.");
}

async function logoutAccount(){
    await setMyOfflineStatus();
    await saveGameData();

    try {
        await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
        console.error("Logout request error:", e);
    }

    currentUser = "Guest";
    myProfile = null;
    applyDeviceLayout();

    localStorage.removeItem("currentPokemonUser");
    localStorage.removeItem("activeChatFriend");
    localStorage.removeItem("activeGroupId");
    localStorage.removeItem("activeChatMode");

    activeChatFriend = "";
    activeGroupId = "";
    activeChatMode = "private";

    await loadGameData();
    showAccountMsg("Logged out. You are now Guest.");
}



function updateAccountName(){
let acc = getCurrentAccount();
let ageText = acc ? (acc.ageGroup || acc.age_group || (acc.age ? (acc.age < 18 ? "Child" : "Adult") : "Not set")) : "Not set";
 
let displayName = getDisplayNameWithRole();
let deleteBtn = document.getElementById("deleteAccountBtn");
let ownerNote = document.getElementById("ownerProtectNote");
let protectedOwner = isOwnerAccount(currentUser) || getAccountRole() === "Owner";
if(deleteBtn){ deleteBtn.disabled = protectedOwner; deleteBtn.title = protectedOwner ? "Owner account cannot be deleted" : "Delete this account"; }
if(ownerNote){ ownerNote.style.display = protectedOwner ? "block" : "none"; }

document.getElementById("accountNameText").innerText = displayName;
document.getElementById("currentAccountText").innerText = displayName;
document.getElementById("currentAgeText").innerText = ageText;
document.getElementById("accountAgeText").innerText = ageText;
document.getElementById("friendsAccountText").innerText = displayName;
if(document.getElementById("groupsAccountText")) document.getElementById("groupsAccountText").innerText = displayName;
if(document.getElementById("achievementsAccountText")) document.getElementById("achievementsAccountText").innerText = displayName;
if(document.getElementById("dailyAccountText")) document.getElementById("dailyAccountText").innerText = displayName;
if(document.getElementById("notificationsAccountText")) document.getElementById("notificationsAccountText").innerText = displayName;
}
async function deleteCurrentAccount(){
let me = getCurrentAccount();

if(!me){
showAccountMsg("Guest account cannot be deleted.");
return;
}

let usernameToDelete = currentUser;

if(isOwnerAccount(usernameToDelete) || getAccountRole() === "Owner"){
showAccountMsg("Owner account is protected. You cannot delete " + OWNER_USERNAME + ".");
return;
}

let confirmDelete = confirm("Are you sure you want to delete account: " + usernameToDelete + "? This cannot be undone.");

if(!confirmDelete){
return;
}

showAccountMsg("Deleting account...");

// Clean up groups where this user is a member but not admin (remove from members array)
let { data: memberGroups } = await db
.from("groups")
.select("id, admin, members")
.contains("members", JSON.stringify([usernameToDelete]));

for(let group of (memberGroups || [])){
let newMembers = group.members.filter(m => m !== usernameToDelete);

if(group.admin === usernameToDelete){
if(newMembers.length > 0){
// Reassign admin to the next member
await db
.from("groups")
.update({ members: newMembers, admin: newMembers[0] })
.eq("id", group.id);

await db
.from("group_messages")
.insert({
group_id: group.id,
from_username: null,
text: usernameToDelete + " deleted their account. " + newMembers[0] + " is now admin.",
is_system: true
});
}else{
// No members left, delete the group entirely
await db.from("groups").delete().eq("id", group.id);
}

}else{
await db
.from("groups")
.update({ members: newMembers })
.eq("id", group.id);

await db
.from("group_messages")
.insert({
group_id: group.id,
from_username: null,
text: usernameToDelete + " deleted their account and left the group.",
is_system: true
});
}
}

// Delete the profile row (cascades to friendships, friend_requests, private_messages via FK)
let { error: profileDelErr } = await db
.from("profiles")
.delete()
.eq("username", usernameToDelete);

if(profileDelErr){
showAccountMsg("Error deleting account data: " + profileDelErr.message);
return;
}
currentUser = "Guest";
myProfile = null;
activeChatFriend = "";
activeGroupId = "";
activeChatMode = "private";

localStorage.removeItem("currentPokemonUser");
localStorage.removeItem("activeChatFriend");
localStorage.removeItem("activeGroupId");
localStorage.removeItem("activeChatMode");

loadGameData();
showAccounts();
showAccountMsg("Account deleted. You are now Guest.");
}


async function loginAccount() {
    const loginId = document.getElementById("loginId").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!loginId || !password) {
        showAccountMsg("Enter username and password.");
        return;
    }

    showAccountMsg("Logging in...");

    try {
        const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                username: loginId,
                password: password
            })
        });

        const result = await response.json();

        if (!response.ok || !result.success || !result.user) {
            showAccountMsg(result.message || "Login failed. Please try again.");
            return;
        }

        const profile = result.user;

        if (db) {
    const { data: sbProf } = await db
        .from("profiles")
        .select("is_banned")
        .eq("username", profile.username)
        .maybeSingle();

    if (sbProf && sbProf.is_banned) {
        showAccountMsg("This account is permanently banned for spamming.");
        await fetch("/api/auth/logout", { method: "POST" });
        return;
    }
}

        if (currentUser !== "Guest" && myProfile && currentUser !== profile.username) {
            await saveGameData();
        }

        currentUser = profile.username;
        myProfile = profile;
        myProfile.ageGroup = profile.age_group;

        score = profile.score || 0;
        xp = profile.xp || 0;
        level = profile.level || 1;
        collection = profile.collection || [];
        coins = profile.coins || 0;
        dailyStreak = profile.daily_streak || 0;
        lastDailyClaim = profile.last_daily_claim || null;

        localStorage.setItem("currentPokemonUser", currentUser);
        await syncProfileToSupabase(profile);


        activeChatFriend = "";
        activeGroupId = "";
        activeChatMode = "private";

        localStorage.removeItem("activeChatFriend");
        localStorage.removeItem("activeGroupId");
        localStorage.removeItem("activeChatMode");

        if (document.getElementById("friendMsg")) {
            document.getElementById("friendMsg").innerText = "";
        }

        if (document.getElementById("groupMsg")) {
            document.getElementById("groupMsg").innerText = "";
        }

        if (document.getElementById("friendCollectionView")) {
            document.getElementById("friendCollectionView").innerHTML =
                "Select a friend to view their collection.";
        }

        applyDeviceLayout();

        scoreEl.innerText = score;
        levelEl.innerText = level;
        xpfillEl.style.width = xp + "%";

        if (coinCountEl) coinCountEl.innerText = coins;
        if (streakCountEl) streakCountEl.innerText = dailyStreak;

        updateAccountName();
        updateCollection();

        // These features may still use the old Supabase setup.
        // We will migrate them separately.
        try {
            updateLeaderboard();
            await updateFriendsPage();
            updateGroupsPage();
            updateDailyRewardsPage();
            await updateNotificationBadges();
        } catch (featureError) {
            console.error("A secondary feature failed:", featureError);
        }

        showAccountMsg("Logged in as " + currentUser + ".");

    } catch (error) {
        console.error("Login request failed:", error);
        showAccountMsg("Could not connect to the server. Check that it is running.");
    }
}

function hideAllMainScreens(){
stopChatAutoRefresh();
document.getElementById("menuScreen").style.display = "none";
document.getElementById("screen").style.display = "none";
document.getElementById("settingsPage").style.display = "none";
document.getElementById("accountsPage").style.display = "none";
document.getElementById("friendsPage").style.display = "none";
document.getElementById("groupsPage").style.display = "none";
document.getElementById("achievementsPage").style.display = "none";
document.getElementById("dailyRewardsPage").style.display = "none";
document.getElementById("shopPage").style.display = "none";
document.getElementById("tradingPage").style.display = "none";
document.getElementById("notificationsPage").style.display = "none";
document.getElementById("chatPage").style.display = "none";
}

function showMenu(){
hideAllMainScreens();
document.getElementById("menuScreen").style.display="block";
}

function showQuiz(){
hideAllMainScreens();
document.getElementById("screen").style.display = "block";
loadPokemon();
}

function showSettings(){
hideAllMainScreens();
document.getElementById("settingsPage").style.display="block";
}

function showAccounts(){
hideAllMainScreens();
document.getElementById("accountsPage").style.display="block";
updateAccountName();
}

function showFriends(){
currentUser = localStorage.getItem("currentPokemonUser") || currentUser || "Guest";
hideAllMainScreens();
document.getElementById("friendsPage").style.display = "block";
updateAccountName();
updateFriendsPage();
}

function showGroups(){
currentUser = localStorage.getItem("currentPokemonUser") || currentUser || "Guest";
hideAllMainScreens();
document.getElementById("groupsPage").style.display = "block";
updateAccountName();
updateGroupsPage();
}

function showAchievements(){
currentUser = localStorage.getItem("currentPokemonUser") || currentUser || "Guest";
hideAllMainScreens();
document.getElementById("achievementsPage").style.display = "block";
updateAccountName();
checkAchievements();
updateAchievementsPage();
}

function stopChatAutoRefresh(){
if(chatRefreshInterval){
clearInterval(chatRefreshInterval);
chatRefreshInterval = null;
}
}

function startChatAutoRefresh(){
stopChatAutoRefresh();

chatRefreshInterval = setInterval(async () => {
if(document.getElementById("chatPage").style.display !== "block") return;

if(activeChatMode === "group" && activeGroupId){
await loadGroupChat();
}else if(activeChatMode === "private" && activeChatFriend){
await loadPrivateChat();
}

await updateNotificationBadges();
}, 1000);
}

async function showChat(){
hideAllMainScreens();
document.getElementById("chatPage").style.display = "block";

if(activeChatMode === "group" && activeGroupId !== ""){
await loadGroupChat();
await updateNotificationBadges();
}else if(activeChatFriend !== ""){
activeChatMode = "private";
document.getElementById("chatTitle").innerText = "Private Chat 💬";
document.getElementById("chatFriendName").innerText = activeChatFriend;
await loadPrivateChat();
await updateNotificationBadges();
}else{
document.getElementById("chatTitle").innerText = "Chat 💬";
document.getElementById("chatFriendName").innerText = "No chat selected";
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>Open a private chat from Friends or a group chat from Groups.</div>";
await updateNotificationBadges();
}
}


async function createNotification(username,message,type){
if(!db || !username || username === "Guest") return;

await db
.from("notifications")
.insert({
username: username,
message: message,
type: type || "general",
is_read: false
});
}

async function updateNotificationBadges(){
if(!db || currentUser === "Guest"){
["notificationBadge","notificationBadge2","chatUnreadBadge","chatUnreadBadge2"].forEach(id => {
let el = document.getElementById(id);
if(el) el.style.display = "none";
});
return;
}

let { count: notifCount } = await db
.from("notifications")
.select("id", { count:"exact", head:true })
.eq("username", currentUser)
.eq("is_read", false);

let { count: privateUnread } = await db
.from("private_messages")
.select("id", { count:"exact", head:true })
.eq("to_username", currentUser)
.eq("is_read", false)
.eq("deleted", false);

let { data: myGroups } = await db
.from("groups")
.select("id, members")
.contains("members", JSON.stringify([currentUser]));

let groupUnread = 0;

for(let group of (myGroups || [])){
let { count } = await db
.from("group_messages")
.select("id", { count:"exact", head:true })
.eq("group_id", group.id)
.neq("from_username", currentUser)
.eq("deleted", false)
.not("read_by","cs",JSON.stringify([currentUser]));

groupUnread += count || 0;
}

let chatCount = (privateUnread || 0) + groupUnread;

[["notificationBadge",notifCount],["notificationBadge2",notifCount],["chatUnreadBadge",chatCount],["chatUnreadBadge2",chatCount]].forEach(pair => {
let el = document.getElementById(pair[0]);
let value = pair[1] || 0;
if(el){
el.innerText = value;
el.style.display = value > 0 ? "inline-block" : "none";
}
});
}

async function showNotifications(){
hideAllMainScreens();
document.getElementById("notificationsPage").style.display = "block";
updateAccountName();
await loadNotifications();
}

async function loadNotifications(){
if(currentUser === "Guest"){
document.getElementById("notificationsList").innerHTML = "Login first.";
return;
}

let { data, error } = await db
.from("notifications")
.select("*")
.eq("username", currentUser)
.order("created_at", { ascending:false });

if(error){
document.getElementById("notificationsList").innerHTML = "Could not load notifications.";
return;
}

if(!data || data.length === 0){
document.getElementById("notificationsList").innerHTML = "No notifications yet.";
return;
}

document.getElementById("notificationsList").innerHTML = data.map(n => `
<div class="notificationItem ${n.is_read ? "" : "unreadGlow"}">
<b>${n.is_read ? "Read" : "New"}</b><br>
${escapeHTML(n.message)}<br>
<span class="lastSeen">${new Date(n.created_at).toLocaleString()}</span>
</div>
`).join("");
}

async function markAllNotificationsRead(){
if(currentUser === "Guest") return;

await db
.from("notifications")
.update({ is_read:true })
.eq("username", currentUser);

await loadNotifications();
await updateNotificationBadges();
}

async function clearNotifications(){
if(currentUser === "Guest") return;

await db
.from("notifications")
.delete()
.eq("username", currentUser);

await loadNotifications();
await updateNotificationBadges();
}

async function markPrivateChatRead(){
if(currentUser === "Guest" || !activeChatFriend) return;

let key = getChatKey(currentUser,activeChatFriend);

await db
.from("private_messages")
.update({ is_read:true })
.eq("chat_key", key)
.eq("to_username", currentUser);

await updateNotificationBadges();
}

async function markGroupChatRead(){
if(currentUser === "Guest" || !activeGroupId) return;

let { data: messages } = await db
.from("group_messages")
.select("id, read_by")
.eq("group_id", activeGroupId)
.neq("from_username", currentUser);

for(let msg of (messages || [])){
let readBy = msg.read_by || [];

if(!readBy.includes(currentUser)){
readBy.push(currentUser);

await db
.from("group_messages")
.update({ read_by: readBy })
.eq("id", msg.id);
}
}

await updateNotificationBadges();
}

async function deletePrivateMessage(messageId){
let confirmDelete = confirm("Delete this message?");
if(!confirmDelete) return;

await db
.from("private_messages")
.update({
deleted: true,
text: ""
})
.eq("id", messageId)
.eq("from_username", currentUser);

await loadPrivateChat();
await updateNotificationBadges();
}

async function deleteGroupMessage(messageId){
let confirmDelete = confirm("Delete this message?");
if(!confirmDelete) return;

await db
.from("group_messages")
.update({
deleted: true,
text: ""
})
.eq("id", messageId)
.eq("from_username", currentUser);

await loadGroupChat();
await updateNotificationBadges();
startChatAutoRefresh();
}

async function updateLeaderboard(){

    try{

        const response = await fetch("/api/auth/leaderboard");

        const result = await response.json();

        if(!result.success || !result.leaderboard || result.leaderboard.length === 0){

            document.getElementById("leaderboard").innerHTML = "No players yet.";

            return;
        }

        document.getElementById("leaderboard").innerHTML =
            result.leaderboard.map((row, index) =>
                `${index + 1}. ${escapeHTML(row.username)} : ${row.score}`
            ).join("<br>");

    }catch(error){

        console.error("Leaderboard error:", error);

        document.getElementById("leaderboard").innerHTML =
            "Unable to load leaderboard.";

    }

}

async function sendFriendRequest(){
if(!db){ showFriendMsg("Supabase did not load. Check internet, then refresh."); return; }

let me = await ensureLoggedInProfile();

if(!me){
showFriendMsg("Guest cannot send friend requests. Please login first.");
return;
}

let targetName = document.getElementById("friendSearchInput").value.trim();

if(targetName === ""){
showFriendMsg("Enter a username.");
return;
}

if(targetName === "Guest"){
showFriendMsg("Guest cannot receive friend requests.");
return;
}

if(targetName === currentUser){
showFriendMsg("You cannot add yourself.");
return;
}

showFriendMsg("Sending request...");

let { data: targets, error: targetErr } = await db
.from("profiles")
.select("username, age_group")
.ilike("username", targetName)
.limit(1);
let target = targets && targets[0];

if(targetErr){
showFriendMsg("Search error: " + (targetErr.message || "check server"));
return;
}
if(!target){
showFriendMsg("Player not found (make sure they have logged in at least once).");
return;
}
targetName = target.username;

if(target.age_group !== myProfile.age_group){
showFriendMsg("Blocked: Child accounts can only add Child accounts. Adult accounts can only add Adult accounts.");
return;
}

// Check if already friends
let [a,b] = [currentUser, targetName].sort();
let { data: existingFriendship } = await db
.from("friendships")
.select("id")
.eq("user_a", a)
.eq("user_b", b)
.maybeSingle();

if(existingFriendship){
showFriendMsg("You are already friends.");
return;
}

// Check if a request already exists (either direction)
let { data: existingRequest } = await db
.from("friend_requests")
.select("id, from_username, to_username")
.or(`and(from_username.eq.${currentUser},to_username.eq.${targetName}),and(from_username.eq.${targetName},to_username.eq.${currentUser})`)
.maybeSingle();

if(existingRequest){
if(existingRequest.from_username === currentUser){
showFriendMsg("Friend request already sent.");
}else{
showFriendMsg(targetName + " has already sent you a friend request. Check your Friend Requests list.");
}
return;
}

let { error: insertErr } = await db
.from("friend_requests")
.insert({ from_username: currentUser, to_username: targetName });

if(insertErr){
showFriendMsg("Error sending request: " + insertErr.message);
return;
}

showFriendMsg("Friend request sent to " + targetName + ".");
document.getElementById("friendSearchInput").value = "";
updateFriendsPage();
}

async function acceptFriendRequest(username){
let me = await ensureLoggedInProfile();
if(!me || username === "Guest") return;

let { data: other, error: otherErr } = await db
.from("profiles")
.select("username, age_group")
.eq("username", username)
.maybeSingle();

if(otherErr || !other){
showFriendMsg("That account no longer exists.");
updateFriendsPage();
return;
}

// Remove the request first regardless of outcome
await db
.from("friend_requests")
.delete()
.eq("from_username", username)
.eq("to_username", currentUser);

if(other.age_group !== myProfile.age_group){
showFriendMsg("Request blocked because age groups do not match.");
updateFriendsPage();
return;
}

let [a,b] = [currentUser, username].sort();

let { error: friendErr } = await db
.from("friendships")
.insert({ user_a: a, user_b: b });

if(friendErr && !friendErr.message.includes("duplicate")){
showFriendMsg("Error accepting request: " + friendErr.message);
updateFriendsPage();
return;
}

checkAchievements();
showFriendMsg("You accepted " + username + ".");
updateFriendsPage();
}

async function declineFriendRequest(username){
let me = await ensureLoggedInProfile();
if(!me) return;

await db
.from("friend_requests")
.delete()
.eq("from_username", username)
.eq("to_username", currentUser);

showFriendMsg("Declined " + username + ".");
updateFriendsPage();
}

async function showFriendCollection(username){
let me = await ensureLoggedInProfile();

if(!me){
document.getElementById("friendCollectionView").innerHTML = "Select a friend to view their collection.";
return;
}

let [a,b] = [currentUser, username].sort();
let { data: friendship } = await db
.from("friendships")
.select("id")
.eq("user_a", a)
.eq("user_b", b)
.maybeSingle();

if(!friendship){
document.getElementById("friendCollectionView").innerHTML = "You can only view friend collections.";
return;
}

let { data: friend, error: friendErr } = await db
.from("profiles")
.select("collection")
.eq("username", username)
.maybeSingle();

if(friendErr || !friend){
document.getElementById("friendCollectionView").innerHTML = "Friend not found.";
return;
}

let collectionData = friend.collection || [];

if(collectionData.length === 0){
document.getElementById("friendCollectionView").innerHTML = username + " has no Pokémon collected yet.";
return;
}

document.getElementById("friendCollectionView").innerHTML = collectionData.map(p => {
let image = p.image || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${p.id}.png`;
return `
<div class="card">
<img src="${image}" alt="${p.name}">
<p>${p.name}</p>
<div class="rarityBadge ${getRarityClass(p.rarity || getRarity(p.id,p.shiny))}">${p.rarity || getRarity(p.id,p.shiny)}</div>
</div>
`;
}).join("");
}

var onlineStatusCache = {};

async function refreshOnlineStatusCache(usernames) {
    if (!db || !Array.isArray(usernames) || usernames.length === 0) return;
    try {
        const { data } = await db
            .from("profiles")
            .select("username, last_active")
            .in("username", usernames);
        (data || []).forEach(row => {
            onlineStatusCache[row.username] = row.last_active || null;
        });
    } catch (err) {
        console.warn("Online status check skipped:", err.message);
    }
}

function isUserOnline(username) {
    const lastSeen = onlineStatusCache[username];
    if (!lastSeen) return false;
    return (Date.now() - new Date(lastSeen).getTime()) < 30000;
}

async function updateFriendsPage(){
if(!db){ if(document.getElementById("friendRequestsList")){document.getElementById("friendRequestsList").innerHTML="Supabase not loaded.";document.getElementById("friendsList").innerHTML="Supabase not loaded.";} return; }

let me = await ensureLoggedInProfile();

if(!document.getElementById("friendRequestsList")) return;

if(currentUser === "Guest" || !me){
document.getElementById("friendRequestsList").innerHTML = "Login first to see friend requests.";
document.getElementById("friendsList").innerHTML = "Login first to see friends.";
document.getElementById("friendCollectionView").innerHTML = "Login first to view collections.";
document.getElementById("friendMsg").innerText = "Guest cannot send or receive friend requests. Please login first.";
return;
}

// Fetch incoming friend requests
let { data: requests } = await db
.from("friend_requests")
.select("from_username")
.eq("to_username", currentUser);

let requestNames = (requests || []).map(r => r.from_username);

// Fetch friendships
let { data: friendships } = await db
.from("friendships")
.select("user_a, user_b")
.or(`user_a.eq.${currentUser},user_b.eq.${currentUser}`);

let friendNames = (friendships || []).map(f => f.user_a === currentUser ? f.user_b : f.user_a);

// Fetch profile info (title) for everyone we need to display

// Filter out banned users from requests and friends
let checkNames = [...new Set([...requestNames, ...friendNames])];
if (checkNames.length > 0) {
    let { data: banCheck } = await db.from("profiles").select("username, is_banned").in("username", checkNames);
    let bannedSet = new Set((banCheck || []).filter(p => p.is_banned).map(p => p.username));
    requestNames = requestNames.filter(n => !bannedSet.has(n));
    friendNames = friendNames.filter(n => !bannedSet.has(n));
}

let allNames = [...new Set([...requestNames, ...friendNames])];
let profilesByName = {};

if(allNames.length > 0){
let { data: profilesData } = await db
.from("profiles")
.select("username, title")
.in("username", allNames);

(profilesData || []).forEach(p => profilesByName[p.username] = p);

await refreshOnlineStatusCache(allNames);
}

if(requestNames.length === 0){
document.getElementById("friendRequestsList").innerHTML = "No requests yet.";
}else{
document.getElementById("friendRequestsList").innerHTML = requestNames.map(name => `
<div class="friendRow">
<div>
<div>
${escapeHTML(name)} <span class="titleBadge">${escapeHTML((profilesByName[name] && profilesByName[name].title) || "No Title")}</span>
${isUserOnline(name)
? "<span class='onlineDot'>● Online</span>"
: "<span class='offlineDot'>● Offline</span>"}
</div>

<div class="lastSeen">
Last Seen:
${isUserOnline(name)
? "Now"
: formatLastSeen(onlineStatusCache[name])}
</div>
</div>

<span>
<button class="goodBtn" onclick="acceptFriendRequest('${name}')">Accept</button>
<button class="dangerBtn" onclick="declineFriendRequest('${name}')">Decline</button>
</span>
</div>
`).join("");
}

if(friendNames.length === 0){
document.getElementById("friendsList").innerHTML = "No friends yet.";
}else{
document.getElementById("friendsList").innerHTML = friendNames.map(name => `
<div class="friendRow">
<div>
<div>
${escapeHTML(name)} <span class="titleBadge">${escapeHTML((profilesByName[name] && profilesByName[name].title) || "No Title")}</span>
${isUserOnline(name)
? "<span class='onlineDot'>● Online</span>"
: "<span class='offlineDot'>● Offline</span>"}
</div>

<div class="lastSeen">
Last Seen:
${isUserOnline(name)
? "Now"
: formatLastSeen(onlineStatusCache[name])}
</div>
</div>

<span>
<button onclick="showFriendCollection('${name}')">View Collection</button>
<button onclick="openPrivateChat('${name}')">Chat</button>
</span>
</div>
`).join("");
}
}

function showFriendMsg(text){
document.getElementById("friendMsg").innerText = text;
}

function getChatKey(user1,user2){
return [user1,user2].sort().join("_");
}

function censorMessage(text){
let badWords = [
"badword","idiot","stupid","dumb","shut up","loser","trash","noob",
"fuck","shit","bitch","bastard","asshole","crap","dick","piss",
"cunt","slut","whore","retard","fag","nigger","nigga","cock","pussy",
"damn","douche","jerk","moron","scum","freak","hell"
];

let leetMap = {
"4":"a","@":"a","3":"e","1":"i","!":"i","|":"i","0":"o","5":"s","$":"s","7":"t","+":"t"
};

function normalize(str){
let out = "";
for(let ch of str.toLowerCase()){
out += leetMap[ch] || ch;
}
return out;
}

let normalized = normalize(text);
let result = text.split("");

badWords.forEach(word => {
let wordClean = word.toLowerCase().replace(/\s+/g,"");
let strippedChars = [];
let indexMap = [];

for(let i = 0; i < normalized.length; i++){
let ch = normalized[i];
if(/[a-z]/.test(ch)){
strippedChars.push(ch);
indexMap.push(i);
}
}

let stripped = strippedChars.join("");
let startIndex = 0;

while(true){
let found = stripped.indexOf(wordClean, startIndex);
if(found === -1) break;

let before = found === 0 ? "" : stripped[found - 1];
let afterIndex = found + wordClean.length;
let after = afterIndex >= stripped.length ? "" : stripped[afterIndex];

let isWholeWord = before === "" && after === "" || before === "" && after !== "" || before !== "" && after === "" || before !== "" && after !== "";
let boundaryBefore = before === "" || !/[a-z]/.test(before);
let boundaryAfter = after === "" || !/[a-z]/.test(after);

if(boundaryBefore && boundaryAfter){
for(let i = found; i < found + wordClean.length && i < indexMap.length; i++){
let originalPos = indexMap[i];
if(originalPos < result.length) result[originalPos] = "*";
}
}

startIndex = found + 1;
}
});

return result.join("");
}

function escapeHTML(text){
return String(text)
.replace(/&/g,"&amp;")
.replace(/</g,"&lt;")
.replace(/>/g,"&gt;");
}

function hasUnsafeLink(text){
let lower = String(text).toLowerCase();
let blocked = ["javascript:","data:","file:","vbscript:","chrome:","edge:","about:"];
return blocked.some(bad => lower.includes(bad));
}

function isAllowedURL(url){
try{
let u = new URL(url);
let protocolOK = u.protocol === "http:" || u.protocol === "https:";
if(!protocolOK) return false;
return true;
}catch(error){
return false;
}
}

function renderChatText(text){
let safe = escapeHTML(text);
let urlRegex = /(https?:\/\/[^\s<>"']+)/g;

return safe.replace(urlRegex, function(url){
let cleanUrl = url;

while(/[.,!?)]$/.test(cleanUrl)){
cleanUrl = cleanUrl.slice(0,-1);
}

if(!isAllowedURL(cleanUrl)){
return url;
}

let host = "";
try{
host = new URL(cleanUrl).hostname.toLowerCase();
}catch(error){
return url;
}

let isYoutube = host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be";
let cls = isYoutube ? "chatLink youtubeLink" : "chatLink";

return `<a class="${cls}" href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${cleanUrl}</a>` + url.slice(cleanUrl.length);
});
}

function validateChatText(text){
if(hasUnsafeLink(text)){
return "That link type is blocked for safety.";
}
return "";
}


async function isFriendWith(username){
let [a,b] = [currentUser, username].sort();
let { data } = await db
.from("friendships")
.select("id")
.eq("user_a", a)
.eq("user_b", b)
.maybeSingle();

return Boolean(data);
}

async function openPrivateChat(friendName){
let me = await ensureLoggedInProfile();

if(!me){
alert("Login first.");
return;
}

if(!(await isFriendWith(friendName))){
alert("You can only chat with friends.");
return;
}

let { data: friend, error: friendErr } = await db
.from("profiles")
.select("username, age_group")
.eq("username", friendName)
.maybeSingle();

if(friendErr || !friend){
alert("Friend not found.");
return;
}

if(myProfile.age_group !== friend.age_group){
alert("Chat blocked because age groups do not match.");
return;
}

activeChatMode = "private";
activeChatFriend = friendName;
activeGroupId = "";
localStorage.setItem("activeChatMode",activeChatMode);
localStorage.setItem("activeChatFriend",activeChatFriend);
localStorage.removeItem("activeGroupId");

hideAllMainScreens();
document.getElementById("chatPage").style.display = "block";
document.getElementById("chatFriendName").innerText = friendName;

await loadPrivateChat();
await updateNotificationBadges();
}

async function loadPrivateChat(){
if(activeChatFriend === ""){
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>Open a friend chat from the Friends page.</div>";
return;
}

let me = getCurrentAccount();

if(!me || !(await isFriendWith(activeChatFriend))){
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>Open a friend chat from the Friends page.</div>";
return;
}

let key = getChatKey(currentUser,activeChatFriend);

let { data: messages, error } = await db
.from("private_messages")
.select("id, from_username, text, created_at, deleted")
.eq("chat_key", key)
.order("created_at", { ascending: true });

if(error || !messages || messages.length === 0){
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>No messages yet. Say hi!</div>";
return;
}

document.getElementById("chatMessages").innerHTML = messages.map(msg => {
if(msg.deleted){
return `<div class="chatMsg deletedMsg"><b>${escapeHTML(msg.from_username)}</b> deleted this message</div>`;
}

return `<div class="chatMsg"><b>${escapeHTML(msg.from_username)}:</b> ${renderChatText(msg.text)} ${msg.from_username === currentUser ? `<button class="deleteMsgBtn" onclick="deletePrivateMessage('${msg.id}')">Delete</button>` : ""}</div>`;
}).join("");

document.getElementById("chatMessages").scrollTop = document.getElementById("chatMessages").scrollHeight;
markPrivateChatRead();
}

async function sendPrivateChat(){
let me = await ensureLoggedInProfile();

if(!me){
alert("Login first.");
return;
}

if(activeChatFriend === ""){
alert("Open a friend chat first.");
return;
}

if(!(await isFriendWith(activeChatFriend))){
alert("You can only chat with friends.");
return;
}

let { data: friend } = await db
.from("profiles")
.select("age_group")
.eq("username", activeChatFriend)
.maybeSingle();

if(!friend || myProfile.age_group !== friend.age_group){
alert("Chat blocked because age groups do not match.");
return;
}

let input = document.getElementById("chatInput");
let text = input.value.trim();

if(text === "") return;

let linkError = validateChatText(text);
if(linkError){
alert(linkError);
return;
}

text = censorMessage(text);

let key = getChatKey(currentUser,activeChatFriend);

let { error } = await db
.from("private_messages")
.insert({ chat_key: key, from_username: currentUser, to_username: activeChatFriend, text: text, is_read: false });

if(error){
alert("Error sending message: " + error.message);
return;
}

await createNotification(activeChatFriend,currentUser + " sent you a message.","chat");
await updateNotificationBadges();

if(myProfile.stats){
myProfile.stats.chats = (myProfile.stats.chats || 0) + 1;
await db
.from("profiles")
.update({ stats: myProfile.stats })
.eq("username", currentUser);
checkAchievements();
}

input.value = "";
await loadPrivateChat();
await updateNotificationBadges();

setTimeout(async () => {
await loadPrivateChat();
await updateNotificationBadges();
}, 500);
}



const ACHIEVEMENTS = [
{id:"first_catch",name:"First Catch",desc:"Collect your first Pokémon.",title:"First Catcher"},
{id:"quiz_rookie",name:"Quiz Rookie",desc:"Get 10 correct answers.",title:"Quiz Rookie"},
{id:"quiz_master",name:"Quiz Master",desc:"Get 50 correct answers.",title:"Quiz Master"},
{id:"lucky_trainer",name:"Lucky Trainer",desc:"Find your first Shiny Pokémon.",title:"Lucky Trainer"},
{id:"social_butterfly",name:"Social Butterfly",desc:"Make 3 friends.",title:"Social Butterfly"},
{id:"group_leader",name:"Group Leader",desc:"Create your first group.",title:"Group Leader"},
{id:"chatterbox",name:"Chatterbox",desc:"Send 25 chat messages.",title:"Chatterbox"},
{id:"pokedex_explorer",name:"Pokédex Explorer",desc:"Collect 25 Pokémon.",title:"Pokédex Explorer"},
{id:"champion",name:"Champion",desc:"Reach Level 10.",title:"Champion"}
];

async function unlockAchievement(id){
let me = getCurrentAccount();
if(!me) return;

if(!me.achievements) me.achievements = [];

if(!me.achievements.includes(id)){
me.achievements.push(id);
await db
.from("profiles")
.update({ achievements: me.achievements })
.eq("username", currentUser);
}
}

async function checkAchievements(){
let me = getCurrentAccount();
if(!me) return;

if(!me.stats) me.stats = {correct:0,chats:0,groupsCreated:0};
if(!me.achievements) me.achievements = [];

let { count: friendCount } = await db
.from("friendships")
.select("id", { count: "exact", head: true })
.or(`user_a.eq.${currentUser},user_b.eq.${currentUser}`);

if((me.collection || []).length >= 1) unlockAchievement("first_catch");
if((me.stats.correct || me.score || 0) >= 10) unlockAchievement("quiz_rookie");
if((me.stats.correct || me.score || 0) >= 50) unlockAchievement("quiz_master");
if((me.collection || []).some(p => p.shiny)) unlockAchievement("lucky_trainer");
if((friendCount || 0) >= 3) unlockAchievement("social_butterfly");
if((me.stats.groupsCreated || 0) >= 1) unlockAchievement("group_leader");
if((me.stats.chats || 0) >= 25) unlockAchievement("chatterbox");
if((me.collection || []).length >= 25) unlockAchievement("pokedex_explorer");
if((me.level || 1) >= 10) unlockAchievement("champion");
}

function updateAchievementsPage(){
let me = getCurrentAccount();

if(!document.getElementById("achievementsList")) return;

if(!me){
document.getElementById("achievementsList").innerHTML = "Login first.";
document.getElementById("titleSelect").innerHTML = "<option>No Title</option>";
document.getElementById("currentTitleText").innerText = "No Title";
return;
}

if(!me.achievements) me.achievements = [];
if(!me.title) me.title = "No Title";

document.getElementById("currentTitleText").innerText = me.title;

let unlockedTitles = ["No Title"];

ACHIEVEMENTS.forEach(a => {
if(me.achievements.includes(a.id)){
unlockedTitles.push(a.title);
}
});

document.getElementById("titleSelect").innerHTML = unlockedTitles.map(title =>
`<option value="${title}" ${title === me.title ? "selected" : ""}>${title}</option>`
).join("");

document.getElementById("achievementsList").innerHTML = ACHIEVEMENTS.map(a => {
let unlocked = me.achievements.includes(a.id);
return `
<div class="achievementCard ${unlocked ? "achievementUnlocked" : ""}">
<b>${unlocked ? "🏅" : "🔒"} ${a.name}</b>
<div class="${unlocked ? "" : "lockedText"}">${a.desc}</div>
<div class="smallText">Title: ${a.title}</div>
</div>
`;
}).join("");
}

async function setTrainerTitle(){
let me = getCurrentAccount();

if(!me){
document.getElementById("achievementMsg").innerText = "Login first.";
return;
}

let chosenTitle = document.getElementById("titleSelect").value;
myProfile.title = chosenTitle;

let { error } = await db
.from("profiles")
.update({ title: chosenTitle })
.eq("username", currentUser);

if(error){
document.getElementById("achievementMsg").innerText = "Error updating title: " + error.message;
return;
}

updateAccountName();
updateAchievementsPage();
document.getElementById("achievementMsg").innerText = "Title updated.";
}


async function getCurrentGroups(){
let me = getCurrentAccount();
if(!me) return [];

let { data, error } = await db
.from("groups")
.select("*")
.contains("members", JSON.stringify([currentUser]));

if(error || !data) return [];

return data;
}

async function createGroupChat(){
let me = await ensureLoggedInProfile();

if(!me){
showGroupMsg("Guest cannot create groups. Please login first.");
return;
}

let groupName = document.getElementById("groupNameInput").value.trim();

if(groupName === ""){
showGroupMsg("Enter a group name.");
return;
}

let { data: newGroup, error } = await db
.from("groups")
.insert({
name: groupName,
admin: currentUser,
age_group: myProfile.age_group,
members: [currentUser]
})
.select()
.single();

if(error){
showGroupMsg("Error creating group: " + error.message);
return;
}

await db
.from("group_messages")
.insert({
group_id: newGroup.id,
from_username: null,
text: currentUser + " created the group.",
is_system: true
});

if(myProfile.stats){
myProfile.stats.groupsCreated = (myProfile.stats.groupsCreated || 0) + 1;
await db
.from("profiles")
.update({ stats: myProfile.stats })
.eq("username", currentUser);
checkAchievements();
}

document.getElementById("groupNameInput").value = "";
showGroupMsg("Group created.");
updateGroupsPage();
}

async function updateGroupsPage(){
if(!db){ if(document.getElementById("groupsList")) document.getElementById("groupsList").innerHTML="Supabase not loaded."; return; }

if(!document.getElementById("groupsList")) return;

let me = await ensureLoggedInProfile();

if(!me){
document.getElementById("groupsList").innerHTML = "Login first.";
document.getElementById("groupMembersView").innerHTML = "Login first.";
document.getElementById("groupFriendSelect").innerHTML = "<option value=''>Login first</option>";
document.getElementById("groupMsg").innerText = "Guest cannot use group chats.";
return;
}

let myGroups = await getCurrentGroups();

if(myGroups.length === 0){
document.getElementById("groupsList").innerHTML = "No groups yet.";
}else{
document.getElementById("groupsList").innerHTML = myGroups.map(group => `
<div class="groupRow">
<div>
<b>${escapeHTML(group.name)}</b>
<div class="lastSeen">${group.members.length} member(s) ${group.admin === currentUser ? "• You are admin" : ""}</div>
</div>
<span>
<button onclick="openGroupChat('${group.id}')">Open</button>
${group.admin === currentUser ? `<button class="dangerBtn" onclick="deleteGroup('${group.id}')">Delete</button>` : ""}
</span>
</div>
`).join("");
}

if(activeGroupId){
let activeGroup = myGroups.find(g => g.id === activeGroupId);
if(activeGroup && activeGroup.members.includes(currentUser)){
await showGroupMembers(activeGroupId, activeGroup);
await updateGroupFriendSelect(activeGroupId, activeGroup);
}else{
document.getElementById("groupMembersView").innerHTML = "Open a group to see members.";
document.getElementById("groupFriendSelect").innerHTML = "<option value=''>Open a group first</option>";
}
}else{
document.getElementById("groupMembersView").innerHTML = "Open a group to see members.";
document.getElementById("groupFriendSelect").innerHTML = "<option value=''>Open a group first</option>";
}
}

function showGroupMsg(text){
document.getElementById("groupMsg").innerText = text;
}

async function showGroupMembers(groupId, groupData){
let group = groupData;

if(!group){
let { data } = await db.from("groups").select("*").eq("id", groupId).maybeSingle();
group = data;
}

if(!group){
document.getElementById("groupMembersView").innerHTML = "Group not found.";
return;
}

await refreshOnlineStatusCache(group.members);

document.getElementById("groupMembersView").innerHTML = group.members.map(member => {
let isAdmin = member === group.admin;
let removeButton = group.admin === currentUser && member !== currentUser
? `<button class="dangerBtn" onclick="removeMemberFromGroup('${groupId}','${member}')">Remove</button>`
: "";

return `
<div class="groupRow">
<span>
${escapeHTML(member)} ${isAdmin ? "👑 Admin" : ""}
<div class="lastSeen">${isUserOnline(member) ? "● Online" : "● Offline"}</div>
</span>
<span>${removeButton}</span>
</div>
`;
}).join("");
}

async function updateGroupFriendSelect(groupId, groupData){
let me = getCurrentAccount();
let group = groupData;

if(!group){
let { data } = await db.from("groups").select("*").eq("id", groupId).maybeSingle();
group = data;
}

let select = document.getElementById("groupFriendSelect");

if(!me || !group){
select.innerHTML = "<option value=''>Open a group first</option>";
return;
}

if(group.admin !== currentUser){
select.innerHTML = "<option value=''>Only admin can add members</option>";
return;
}

// Get my friends
let { data: friendships } = await db
.from("friendships")
.select("user_a, user_b")
.or(`user_a.eq.${currentUser},user_b.eq.${currentUser}`);

let friendNames = (friendships || []).map(f => f.user_a === currentUser ? f.user_b : f.user_a);

let choices = friendNames.filter(name => !group.members.includes(name));

if(choices.length === 0){
select.innerHTML = "<option value=''>No friends available to add</option>";
return;
}

// Filter by age group match
let { data: profilesData } = await db
.from("profiles")
.select("username, age_group")
.in("username", choices);

choices = (profilesData || [])
.filter(p => p.age_group === myProfile.age_group)
.map(p => p.username);

if(choices.length === 0){
select.innerHTML = "<option value=''>No friends available to add</option>";
return;
}

select.innerHTML = "<option value=''>Choose friend</option>" + choices.map(name =>
`<option value="${name}">${name}</option>`
).join("");
}

async function addFriendToGroup(){
let me = await ensureLoggedInProfile();

if(!me){
showGroupMsg("Login first.");
return;
}

if(!activeGroupId){
showGroupMsg("Open a group first.");
return;
}

let { data: group, error: groupErr } = await db
.from("groups")
.select("*")
.eq("id", activeGroupId)
.maybeSingle();

if(groupErr || !group){
showGroupMsg("Group not found.");
return;
}

if(group.admin !== currentUser){
showGroupMsg("Only the group admin can add members.");
return;
}

let friendName = document.getElementById("groupFriendSelect").value;

if(friendName === ""){
showGroupMsg("Choose a friend to add.");
return;
}

if(!(await isFriendWith(friendName))){
showGroupMsg("You can only add friends.");
return;
}

let { data: friend } = await db
.from("profiles")
.select("age_group")
.eq("username", friendName)
.maybeSingle();

if(!friend || friend.age_group !== myProfile.age_group){
showGroupMsg("Blocked: group members must be in the same age group.");
return;
}

if(group.members.includes(friendName)){
showGroupMsg("That friend is already in the group.");
return;
}

let newMembers = [...group.members, friendName];

let { error: updateErr } = await db
.from("groups")
.update({ members: newMembers })
.eq("id", activeGroupId);

if(updateErr){
showGroupMsg("Error adding member: " + updateErr.message);
return;
}

await db
.from("group_messages")
.insert({
group_id: activeGroupId,
from_username: null,
text: friendName + " joined the group.",
is_system: true
});

showGroupMsg(friendName + " added to the group.");
updateGroupsPage();
loadGroupChat();
}

async function removeMemberFromGroup(groupId, memberName){
let { data: group, error: groupErr } = await db
.from("groups")
.select("*")
.eq("id", groupId)
.maybeSingle();

if(groupErr || !group || group.admin !== currentUser){
showGroupMsg("Only admin can remove members.");
return;
}

let newMembers = group.members.filter(name => name !== memberName);

let { error: updateErr } = await db
.from("groups")
.update({ members: newMembers })
.eq("id", groupId);

if(updateErr){
showGroupMsg("Error removing member: " + updateErr.message);
return;
}

await db
.from("group_messages")
.insert({
group_id: groupId,
from_username: null,
text: memberName + " was removed by " + currentUser + ".",
is_system: true
});

showGroupMsg(memberName + " removed.");
updateGroupsPage();
loadGroupChat();
}

async function deleteGroup(groupId){
let { data: group, error: groupErr } = await db
.from("groups")
.select("admin")
.eq("id", groupId)
.maybeSingle();

if(groupErr || !group || group.admin !== currentUser){
showGroupMsg("Only admin can delete this group.");
return;
}

let { error } = await db
.from("groups")
.delete()
.eq("id", groupId);

if(error){
showGroupMsg("Error deleting group: " + error.message);
return;
}

if(activeGroupId === groupId){
activeGroupId = "";
localStorage.removeItem("activeGroupId");
}

showGroupMsg("Group deleted.");
updateGroupsPage();
}

async function openGroupChat(groupId){
let me = await ensureLoggedInProfile();

if(!me){
alert("Login first.");
return;
}

let { data: group, error } = await db
.from("groups")
.select("*")
.eq("id", groupId)
.maybeSingle();

if(error || !group){
alert("Group not found.");
return;
}

if(!group.members.includes(currentUser)){
alert("You are not in this group.");
return;
}

if(group.age_group !== myProfile.age_group){
alert("Group blocked because age groups do not match.");
return;
}

activeChatMode = "group";
activeGroupId = groupId;
activeChatFriend = "";

localStorage.setItem("activeChatMode",activeChatMode);
localStorage.setItem("activeGroupId",activeGroupId);
localStorage.removeItem("activeChatFriend");

hideAllMainScreens();
document.getElementById("chatPage").style.display = "block";

await loadGroupChat();
await updateNotificationBadges();
updateGroupsPage();
}

async function loadGroupChat(){
if(!activeGroupId){
document.getElementById("chatTitle").innerText = "Group Chat 👥";
document.getElementById("chatFriendName").innerText = "No group selected";
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>Open a group from the Groups page.</div>";
return;
}

let { data: group, error } = await db
.from("groups")
.select("*")
.eq("id", activeGroupId)
.maybeSingle();

if(error || !group || !group.members.includes(currentUser)){
document.getElementById("chatTitle").innerText = "Group Chat 👥";
document.getElementById("chatFriendName").innerText = "No group selected";
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>Open a group from the Groups page.</div>";
return;
}

document.getElementById("chatTitle").innerText = "Group Chat 👥";
document.getElementById("chatFriendName").innerText = group.name;

let { data: messages, error: msgErr } = await db
.from("group_messages")
.select("id, from_username, text, is_system, created_at, read_by, deleted")
.eq("group_id", activeGroupId)
.order("created_at", { ascending: true });

if(msgErr || !messages || messages.length === 0){
document.getElementById("chatMessages").innerHTML = "<div class='chatMsg'>No messages yet. Say hi!</div>";
return;
}

document.getElementById("chatMessages").innerHTML = messages.map(msg => {
let time = new Date(msg.created_at).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"});

if(msg.is_system){
return `<div class="chatMsg systemMsg"><b>System:</b> ${renderChatText(msg.text)} <span class="lastSeen">${time}</span></div>`;
}

if(msg.deleted){
return `<div class="chatMsg deletedMsg"><b>${escapeHTML(msg.from_username)}</b> deleted this message <span class="lastSeen">${time}</span></div>`;
}

return `<div class="chatMsg"><b>${escapeHTML(msg.from_username)}:</b> ${renderChatText(msg.text)} <span class="lastSeen">${time}</span> ${msg.from_username === currentUser ? `<button class="deleteMsgBtn" onclick="deleteGroupMessage('${msg.id}')">Delete</button>` : ""}</div>`;
}).join("");

document.getElementById("chatMessages").scrollTop = document.getElementById("chatMessages").scrollHeight;
markGroupChatRead();
}

async function sendGroupChat(){
let me = await ensureLoggedInProfile();

if(!me){
alert("Login first.");
return;
}

if(!activeGroupId){
alert("Open a group first.");
return;
}

let { data: group, error } = await db
.from("groups")
.select("*")
.eq("id", activeGroupId)
.maybeSingle();

if(error || !group || !group.members.includes(currentUser)){
alert("Open a group first.");
return;
}

if(group.age_group !== myProfile.age_group){
alert("Group blocked because age groups do not match.");
return;
}

let input = document.getElementById("chatInput");
let text = input.value.trim();

if(text === "") return;

let linkError = validateChatText(text);
if(linkError){
alert(linkError);
return;
}

text = censorMessage(text);

let { error: insertErr } = await db
.from("group_messages")
.insert({
group_id: activeGroupId,
from_username: currentUser,
text: text,
is_system: false,
read_by: [currentUser]
});

if(insertErr){
alert("Error sending message: " + insertErr.message);
return;
}

if(myProfile.stats){
myProfile.stats.chats = (myProfile.stats.chats || 0) + 1;
await db
.from("profiles")
.update({ stats: myProfile.stats })
.eq("username", currentUser);
checkAchievements();
}

input.value = "";
await loadGroupChat();
await updateNotificationBadges();

setTimeout(async () => {
await loadGroupChat();
await updateNotificationBadges();
}, 500);
}

function sendChatMessage(){
if(activeChatMode === "group"){
sendGroupChat();
}else{
sendPrivateChat();
}
}

function goBackFromChat(){
if(activeChatMode === "group"){
showGroups();
}else{
showFriends();
}
}


function getTodayKey(){
let now = new Date();
return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2,"0") + "-" + String(now.getDate()).padStart(2,"0");
}

function getYesterdayKey(){
let d = new Date();
d.setDate(d.getDate() - 1);
return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}

function getRarity(pokemonId,isShiny){
if(isShiny) return "Legendary";

let id = Number(pokemonId);

if([144,145,146,150,151].includes(id)) return "Legendary";
if(id >= 130 || [3,6,9,59,65,68,94,130,131,134,135,136,142,143].includes(id)) return "Epic";
if(id >= 80 || [25,26,38,45,53,57,78,94].includes(id)) return "Rare";
if(id >= 30) return "Uncommon";
return "Common";
}

function getRarityClass(rarity){
return "rarity" + rarity;
}

function updateDailyRewardsPage(){
let acc = getCurrentAccount();

if(document.getElementById("dailyAccountText")){
document.getElementById("dailyAccountText").innerText = getDisplayName();
}

if(document.getElementById("dailyStreakText")){
document.getElementById("dailyStreakText").innerText = dailyStreak;
}

if(document.getElementById("dailyCoinsText")){
document.getElementById("dailyCoinsText").innerText = coins;
}

if(document.getElementById("lastClaimText")){
document.getElementById("lastClaimText").innerText = lastDailyClaim || "Never";
}
}

async function claimDailyReward(){
let today = getTodayKey();
let yesterday = getYesterdayKey();

if(currentUser === "Guest"){
document.getElementById("dailyMsg").innerText = "Login first to claim daily rewards.";
return;
}

await ensureLoggedInProfile();

if(lastDailyClaim === today){
document.getElementById("dailyMsg").innerText = "You already claimed today's reward.";
return;
}

if(lastDailyClaim === yesterday){
dailyStreak++;
}else{
dailyStreak = 1;
}

let coinReward = 20 + (dailyStreak * 5);
let xpReward = 25;

coins += coinReward;
xp += xpReward;

while(xp >= 100){
level++;
xp -= 100;
}

lastDailyClaim = today;

if(myProfile){
myProfile.coins = coins;
myProfile.daily_streak = dailyStreak;
myProfile.last_daily_claim = lastDailyClaim;
myProfile.xp = xp;
myProfile.level = level;

await db
.from("profiles")
.update({
coins: coins,
daily_streak: dailyStreak,
last_daily_claim: lastDailyClaim,
xp: xp,
level: level
})
.eq("username", currentUser);
}

levelEl.innerText = level;
xpfillEl.style.width = xp + "%";
if(coinCountEl) coinCountEl.innerText = coins;
if(streakCountEl) streakCountEl.innerText = dailyStreak;

updateDailyRewardsPage();
checkAchievements();

document.getElementById("dailyMsg").innerText = "Claimed +" + coinReward + " coins and +" + xpReward + " XP!";
}

function showDailyRewards(){
hideAllMainScreens();
document.getElementById("dailyRewardsPage").style.display = "block";
updateAccountName();
updateDailyRewardsPage();
}


function updateShopPage(){
if(document.getElementById("shopCoinsText")){
document.getElementById("shopCoinsText").innerText = coins;
}
}

async function buyShopItem(item){
if(currentUser === "Guest"){
document.getElementById("shopMsg").innerText = "Login first to use the shop.";
return;
}

await ensureLoggedInProfile();

let cost = 0;
let msg = "";

if(item === "xp30"){
cost = 30;
}else if(item === "level1"){
cost = 80;
}else if(item === "xp150"){
cost = 120;
}else{
document.getElementById("shopMsg").innerText = "Unknown item.";
return;
}

if(coins < cost){
document.getElementById("shopMsg").innerText = "Not enough coins.";
return;
}

coins -= cost;

if(item === "xp30"){
xp += 30;
msg = "Bought XP Snack. +30 XP!";
}else if(item === "level1"){
level += 1;
msg = "Bought Rare Candy. +1 Level!";
}else if(item === "xp150"){
xp += 150;
msg = "Bought Big XP Pack. +150 XP!";
}

while(xp >= 100){
level++;
xp -= 100;
}

if(myProfile){
myProfile.coins = coins;
myProfile.xp = xp;
myProfile.level = level;

await db
.from("profiles")
.update({
coins: coins,
xp: xp,
level: level
})
.eq("username", currentUser);
}

levelEl.innerText = level;
xpfillEl.style.width = xp + "%";
if(coinCountEl) coinCountEl.innerText = coins;

updateShopPage();
checkAchievements();
document.getElementById("shopMsg").innerText = msg;
}

function showShop(){
hideAllMainScreens();
document.getElementById("shopPage").style.display = "block";
updateShopPage();
}

function collectionOptionLabel(p,index){
let rarity = p.rarity || getRarity(p.id,p.shiny);
return (index + 1) + ". " + (p.shiny ? "✨ " : "") + p.name + " [" + rarity + "]";
}

async function loadTradingData(){
let me = await ensureLoggedInProfile();

if(document.getElementById("tradingAccountText")){
document.getElementById("tradingAccountText").innerText = getDisplayName();
}

if(!me){
document.getElementById("tradeFriendSelect").innerHTML = "<option value=''>Login first</option>";
document.getElementById("tradeMyPokemonSelect").innerHTML = "<option value=''>Login first</option>";
document.getElementById("tradeWantPokemonSelect").innerHTML = "<option value=''>Login first</option>";
document.getElementById("incomingTradesList").innerHTML = "Login first.";
document.getElementById("outgoingTradesList").innerHTML = "Login first.";
return;
}

let { data: friendships } = await db
.from("friendships")
.select("user_a, user_b")
.or(`user_a.eq.${currentUser},user_b.eq.${currentUser}`);

let friendNames = (friendships || []).map(f => f.user_a === currentUser ? f.user_b : f.user_a);

if(friendNames.length === 0){
document.getElementById("tradeFriendSelect").innerHTML = "<option value=''>No friends yet</option>";
}else{
document.getElementById("tradeFriendSelect").innerHTML =
"<option value=''>Choose friend</option>" +
friendNames.map(name => `<option value="${name}">${escapeHTML(name)}</option>`).join("");
}

let myCollection = collection || [];

if(myCollection.length === 0){
document.getElementById("tradeMyPokemonSelect").innerHTML = "<option value=''>No Pokémon to trade</option>";
}else{
document.getElementById("tradeMyPokemonSelect").innerHTML =
"<option value=''>Choose your Pokémon</option>" +
myCollection.map((p,i) => `<option value="${i}">${escapeHTML(collectionOptionLabel(p,i))}</option>`).join("");
}

document.getElementById("tradeWantPokemonSelect").innerHTML = "<option value=''>Choose a friend first</option>";

await updateTradeLists();
}

async function updateWantedPokemonSelect(){
let friendName = document.getElementById("tradeFriendSelect").value;

if(friendName === ""){
document.getElementById("tradeWantPokemonSelect").innerHTML = "<option value=''>Choose a friend first</option>";
return;
}

let { data: friend } = await db
.from("profiles")
.select("collection")
.eq("username", friendName)
.maybeSingle();

let friendCollection = friend && friend.collection ? friend.collection : [];

if(friendCollection.length === 0){
document.getElementById("tradeWantPokemonSelect").innerHTML = "<option value=''>Friend has no Pokémon</option>";
return;
}

document.getElementById("tradeWantPokemonSelect").innerHTML =
"<option value=''>Choose friend's Pokémon</option>" +
friendCollection.map((p,i) => `<option value="${i}">${escapeHTML(collectionOptionLabel(p,i))}</option>`).join("");
}

async function sendTradeOffer(){
let me = await ensureLoggedInProfile();

if(!me){
document.getElementById("tradeMsg").innerText = "Login first.";
return;
}

let friendName = document.getElementById("tradeFriendSelect").value;
let myIndex = Number(document.getElementById("tradeMyPokemonSelect").value);
let wantIndex = Number(document.getElementById("tradeWantPokemonSelect").value);

if(friendName === "" || Number.isNaN(myIndex) || Number.isNaN(wantIndex)){
document.getElementById("tradeMsg").innerText = "Choose friend, your Pokémon, and friend's Pokémon.";
return;
}

let myPokemon = collection[myIndex];

let { data: friend } = await db
.from("profiles")
.select("collection, age_group")
.eq("username", friendName)
.maybeSingle();

if(!friend){
document.getElementById("tradeMsg").innerText = "Friend not found.";
return;
}

if(friend.age_group !== myProfile.age_group){
document.getElementById("tradeMsg").innerText = "Trade blocked because age groups do not match.";
return;
}

let friendPokemon = (friend.collection || [])[wantIndex];

if(!myPokemon || !friendPokemon){
document.getElementById("tradeMsg").innerText = "Invalid Pokémon selected.";
return;
}

let { error } = await db
.from("trade_requests")
.insert({
from_username: currentUser,
to_username: friendName,
offered_pokemon: myPokemon,
wanted_pokemon: friendPokemon,
status: "pending"
});

if(error){
document.getElementById("tradeMsg").innerText = "Trade error: " + error.message;
return;
}

await createNotification(friendName,currentUser + " sent you a trade offer.","trade");
await updateNotificationBadges();
document.getElementById("tradeMsg").innerText = "Trade offer sent.";
await updateTradeLists();
}

async function updateTradeLists(){
if(currentUser === "Guest") return;

let { data: incoming } = await db
.from("trade_requests")
.select("*")
.eq("to_username", currentUser)
.eq("status", "pending")
.order("created_at", { ascending:false });

let { data: outgoing } = await db
.from("trade_requests")
.select("*")
.eq("from_username", currentUser)
.order("created_at", { ascending:false });

if(!incoming || incoming.length === 0){
document.getElementById("incomingTradesList").innerHTML = "No incoming trade offers.";
}else{
document.getElementById("incomingTradesList").innerHTML = incoming.map(t => `
<div class="tradeItem">
<b>${escapeHTML(t.from_username)}</b> wants your <b>${escapeHTML(t.wanted_pokemon.name)}</b><br>
They offer: <b>${escapeHTML(t.offered_pokemon.name)}</b><br>
<span class="tradeStatusPending">Pending</span><br>
<button class="goodBtn" onclick="acceptTrade('${t.id}')">Accept</button>
<button class="dangerBtn" onclick="declineTrade('${t.id}')">Decline</button>
</div>
`).join("");
}

if(!outgoing || outgoing.length === 0){
document.getElementById("outgoingTradesList").innerHTML = "No outgoing trade offers.";
}else{
document.getElementById("outgoingTradesList").innerHTML = outgoing.map(t => `
<div class="tradeItem">
To: <b>${escapeHTML(t.to_username)}</b><br>
You offer: <b>${escapeHTML(t.offered_pokemon.name)}</b><br>
You want: <b>${escapeHTML(t.wanted_pokemon.name)}</b><br>
Status: <b>${escapeHTML(t.status)}</b>
</div>
`).join("");
}
}

function pokemonSame(a,b){
return a && b && String(a.name) === String(b.name) && String(a.id) === String(b.id) && Boolean(a.shiny) === Boolean(b.shiny);
}

async function acceptTrade(tradeId){
let me = await ensureLoggedInProfile();
if(!me) return;

let { data: trade, error } = await db
.from("trade_requests")
.select("*")
.eq("id", tradeId)
.eq("to_username", currentUser)
.eq("status", "pending")
.maybeSingle();

if(error || !trade){
document.getElementById("tradeMsg").innerText = "Trade not found.";
return;
}

let { data: sender } = await db
.from("profiles")
.select("collection")
.eq("username", trade.from_username)
.maybeSingle();

let receiverCollection = collection || [];
let senderCollection = sender && sender.collection ? sender.collection : [];

let receiverHasIndex = receiverCollection.findIndex(p => pokemonSame(p, trade.wanted_pokemon));
let senderHasIndex = senderCollection.findIndex(p => pokemonSame(p, trade.offered_pokemon));

if(receiverHasIndex === -1 || senderHasIndex === -1){
await db.from("trade_requests").update({status:"declined"}).eq("id", tradeId);
document.getElementById("tradeMsg").innerText = "Trade failed because one Pokémon is missing.";
await updateTradeLists();
return;
}

let receiverPokemon = receiverCollection[receiverHasIndex];
let senderPokemon = senderCollection[senderHasIndex];

receiverCollection.splice(receiverHasIndex,1);
senderCollection.splice(senderHasIndex,1);

receiverCollection.push(senderPokemon);
senderCollection.push(receiverPokemon);

await db.from("profiles").update({collection: receiverCollection}).eq("username", currentUser);
await db.from("profiles").update({collection: senderCollection}).eq("username", trade.from_username);
await db.from("trade_requests").update({status:"accepted"}).eq("id", tradeId);

collection = receiverCollection;
if(myProfile) myProfile.collection = collection;

updateCollection();
await createNotification(trade.from_username,currentUser + " accepted your trade offer.","trade");
await updateNotificationBadges();
document.getElementById("tradeMsg").innerText = "Trade accepted.";
await updateTradeLists();
}

async function declineTrade(tradeId){
let { data: trade } = await db
.from("trade_requests")
.select("from_username")
.eq("id", tradeId)
.maybeSingle();

await db
.from("trade_requests")
.update({status:"declined"})
.eq("id", tradeId)
.eq("to_username", currentUser);

if(trade && trade.from_username){
await createNotification(trade.from_username,currentUser + " declined your trade offer.","trade");
}

await updateNotificationBadges();
document.getElementById("tradeMsg").innerText = "Trade declined";
await updateTradeLists();
}

function showTrading(){
hideAllMainScreens();
document.getElementById("tradingPage").style.display = "block";
loadTradingData();
}

function addXP(){
xp += 10;
if(xp >= 100){level++;xp = 0}
levelEl.innerText = level;
xpfillEl.style.width = xp + "%";
saveGameData();
checkAchievements();
}

function updateCollection(){
if(collection.length === 0){
document.getElementById("collection").innerHTML = "<p class='smallText'>No Pokémon collected yet.</p>";
return;
}

document.getElementById("collection").innerHTML = collection.map(p => {
let image = p.image || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${p.id}.png`;
return `
<div class="card ${p.shiny ? "shinyCard" : ""}" onclick="showDexInfo('${p.name}')">
<img src="${image}" alt="${p.name}">
<p>${p.shiny ? "✨ " : ""}${p.name}</p>
${p.shiny ? "<div class='shinyLabel'>SHINY</div>" : ""}
<div class="rarityBadge ${getRarityClass(p.rarity || getRarity(p.id,p.shiny))}">${p.rarity || getRarity(p.id,p.shiny)}</div>
</div>
`;
}).join("");
}

function searchDex(){
let text = document.getElementById("search").value.toLowerCase();
document.querySelectorAll(".card").forEach(card => {
card.style.display = card.innerText.toLowerCase().includes(text) ? "block" : "none";
});
}

async function showDexInfo(name){
try{
let res = await fetch("https://pokeapi.co/api/v2/pokemon/" + name);
let data = await res.json();

let species = await fetch("https://pokeapi.co/api/v2/pokemon-species/" + name);
let speciesData = await species.json();

document.getElementById("dexName").innerText = data.name.toUpperCase();
document.getElementById("dexImage").src = data.sprites.other["official-artwork"].front_default;
document.getElementById("dexType").innerText = "Type: " + data.types.map(t => t.type.name).join(", ");
document.getElementById("dexAbilities").innerText = "Abilities: " + data.abilities.map(a => a.ability.name).join(", ");

let entry = speciesData.flavor_text_entries.find(e => e.language.name === "en");
document.getElementById("dexDescription").innerText = entry ? entry.flavor_text.replace(/\f/g," ") : "No description found.";
}catch(error){
document.getElementById("dexDescription").innerText = "Could not load Pokédex info.";
}
}

async function fetchWithRetry(url, retries = 3){
let lastError;
for(let i = 0; i < retries; i++){
try{
let res = await fetch(url);
if(!res.ok) throw new Error("Bad response: " + res.status);
return await res.json();
}catch(err){
lastError = err;
await new Promise(r => setTimeout(r, 300));
}
}
throw lastError;
}


function getPokemonImageURLs(id){
return {
official:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`,
home:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${id}.png`,
dream:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/dream-world/${id}.svg`,
front:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`
};
}

function setSilhouetteImage(url){
let sil = document.getElementById("silhouette");
sil.classList.remove("loadingSilhouette");
sil.style.maskImage = `url("${url}")`;
sil.style.webkitMaskImage = `url("${url}")`;
sil.style.background = document.body.classList.contains("dark") ? "#7b5cff" : "black";
}

function clearSilhouetteImage(){
let sil = document.getElementById("silhouette");
sil.classList.add("loadingSilhouette");
sil.style.maskImage = "none";
sil.style.webkitMaskImage = "none";
sil.style.background = "#7b5cff";
}

function preloadImage(url){
return new Promise((resolve,reject) => {
let img = new Image();
img.crossOrigin = "anonymous";
img.onload = () => resolve(url);
img.onerror = reject;
img.src = url;
});
}

async function getWorkingPokemonImage(id,isShiny){
let urls = getPokemonImageURLs(id);

if(isShiny){
let shiny = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${id}.png`;
try{
return await preloadImage(shiny);
}catch(e){}
}

for(let url of [urls.official, urls.home, urls.front]){
try{
return await preloadImage(url);
}catch(e){}
}

return urls.front;
}

async function loadPokemon(){
answered = false;
nextBtn.disabled = true;

document.getElementById("pokeball").style.display = "none";
document.getElementById("answers").innerHTML = "";
document.getElementById("hint").innerText = "";
document.getElementById("pokemonImage").style.display = "none";
document.getElementById("silhouette").style.display = "block";
clearSilhouetteImage();

let randomId = Math.floor(Math.random() * 151) + 1;
let currentPokemonData = null;

try{
let response = await fetch(`https://pokeapi.co/api/v2/pokemon/${randomId}`);
currentPokemonData = await response.json();
}catch(error){
document.getElementById("hint").innerText = "Pokémon failed to load. Check internet and click Next.";
nextBtn.disabled = false;
console.error("Pokemon fetch error:", error);
return;
}

correctName = currentPokemonData.name;
let pokemonId = currentPokemonData.id;
currentPokemonId = pokemonId;
currentIsShiny = Math.random() < 0.04;

currentSprite = await getWorkingPokemonImage(pokemonId,currentIsShiny);

setSilhouetteImage(currentSprite);

let imageEl = document.getElementById("pokemonImage");
imageEl.src = currentSprite;
imageEl.style.display = "none";

let answerNames = [correctName];

while(answerNames.length < 4){
let wrongId = Math.floor(Math.random() * 151) + 1;

try{
let wrongResponse = await fetch(`https://pokeapi.co/api/v2/pokemon/${wrongId}`);
let wrongData = await wrongResponse.json();

if(!answerNames.includes(wrongData.name)){
answerNames.push(wrongData.name);
}
}catch(error){
let fallbackNames = ["pikachu","charmander","bulbasaur","squirtle","eevee","jigglypuff","meowth","psyduck"];
let fallback = fallbackNames[Math.floor(Math.random() * fallbackNames.length)];
if(!answerNames.includes(fallback)){
answerNames.push(fallback);
}
}
}

answerNames.sort(() => Math.random() - 0.5);

document.getElementById("answers").innerHTML = answerNames.map(name =>
`<button onclick="checkAnswer('${name.replace(/'/g,"\\'")}')">${escapeHTML(name)}</button>`
).join("");

let progress = Math.min(score * 5, 100);
document.getElementById("bar").style.width = progress + "%";
}

async function checkAnswer(choice){
if(answered) return;

answered = true;

let buttons = document.querySelectorAll("#answers button");

buttons.forEach(btn => {
btn.disabled = true;

if(btn.innerText.toLowerCase() === correctName.toLowerCase()){
btn.style.background = "#2ecc71";
}else if(btn.innerText.toLowerCase() === choice.toLowerCase()){
btn.style.background = "#e74c3c";
}
});

document.getElementById("silhouette").style.display = "none";
document.getElementById("pokemonImage").style.display = "block";

if(choice.toLowerCase() === correctName.toLowerCase()){
score++;
addXP();

let rarity = getRarity(currentPokemonId,currentIsShiny);

collection.push({
name: correctName,
id: currentPokemonId,
image: currentSprite,
shiny: currentIsShiny,
rarity: rarity
});

if(myProfile && myProfile.stats){
myProfile.stats.correct = (myProfile.stats.correct || 0) + 1;

await db
.from("profiles")
.update({ stats: myProfile.stats })
.eq("username", currentUser);
}

document.getElementById("hint").innerHTML = currentIsShiny
? `<span class="shinyAlert">Correct! ✨ SHINY ${escapeHTML(correctName)}! Rarity: ${rarity}</span>`
: `Correct! It was ${escapeHTML(correctName)}. Rarity: ${rarity}`;
}else{
document.getElementById("hint").innerText = "Wrong! It was " + correctName + ".";
}

scoreEl.innerText = score;
updateCollection();
await saveGameData();
checkAchievements();

nextBtn.disabled = false;
}

function nextPokemon(){
loadPokemon();
}

window.toggleTheme = toggleTheme;
window.saveDeviceSetting = saveDeviceSetting;
window.showMenu = showMenu;
window.showQuiz = showQuiz;
window.showSettings = showSettings;
window.showAccounts = showAccounts;
window.showFriends = showFriends;
window.showGroups = showGroups;
window.showAchievements = showAchievements;
window.showDailyRewards = showDailyRewards;
window.declineTrade = declineTrade;
window.acceptTrade = acceptTrade;
window.updateWantedPokemonSelect = updateWantedPokemonSelect;
window.sendTradeOffer = sendTradeOffer;
window.showTrading = showTrading;
window.buyShopItem = buyShopItem;
window.showShop = showShop;
window.claimDailyReward = claimDailyReward;
window.showChat = showChat;
window.deleteGroupMessage = deleteGroupMessage;
window.deletePrivateMessage = deletePrivateMessage;
window.clearNotifications = clearNotifications;
window.markAllNotificationsRead = markAllNotificationsRead;
window.showNotifications = showNotifications;
window.createAccount = createAccount;
window.loginAccount = loginAccount;
window.logoutAccount = logoutAccount;
window.deleteCurrentAccount = deleteCurrentAccount;
window.sendFriendRequest = sendFriendRequest;
window.acceptFriendRequest = acceptFriendRequest;
window.declineFriendRequest = declineFriendRequest;
window.showFriendCollection = showFriendCollection;
window.openPrivateChat = openPrivateChat;
window.createGroupChat = createGroupChat;
window.openGroupChat = openGroupChat;
window.deleteGroup = deleteGroup;
window.addFriendToGroup = addFriendToGroup;
window.removeMemberFromGroup = removeMemberFromGroup;
window.setTrainerTitle = setTrainerTitle;
window.sendChatMessage = sendChatMessage;
window.goBackFromChat = goBackFromChat;
window.checkAnswer = checkAnswer;
window.nextPokemon = nextPokemon;
window.searchDex = searchDex;
window.showDexInfo = showDexInfo;

detectDeviceMode();
window.addEventListener("resize", detectDeviceMode);

showMenu();

try{

  function startHeartbeat(){

    setInterval(() => {

       if (currentUser !== "Guest" &&
    typeof updateMyHeartbeat === "function") {
    updateMyHeartbeat();
}

        updateFriendsPage();
        updateGroupsPage();
        updateNotificationBadges();

    }, 5000);

    window.addEventListener("beforeunload", () => {
        setMyOfflineStatus();
    });

}

startHeartbeat();

startHeartbeat();
}catch(error){
console.error("Heartbeat error:", error);
}

loadGameData().catch(error => console.error("loadGameData error:", error));
loadPokemon().catch(error => console.error("loadPokemon error:", error));

// ===== Next extracted script block =====

// ===== Version 2.0 navigation layer =====
(function(){
  const pageMap = {
    home:"menuScreen", quiz:"screen", settings:"settingsPage", accounts:"accountsPage",
    friends:"friendsPage", groups:"groupsPage", achievements:"achievementsPage",
    rewards:"dailyRewardsPage", shop:"shopPage", trading:"tradingPage",
    notifications:"notificationsPage", chat:"chatPage", admin:"v2AdminPage",
    about:"v2AboutPage", credits:"v2CreditsPage"
  };

  const panelData = {
    home:{title:"Home",sub:"Your main dashboard.",buttons:[['🏠 Main Menu','home'],['▶ Play Quiz','quiz'],['👤 Accounts / Login','accounts'],['🏅 Achievements','achievements'],['🎁 Daily Rewards','rewards']]},
    quiz:{title:"Quiz",sub:"Guess Pokémon and collect rewards.",buttons:[['▶ Start Quiz','quiz'],['🏅 Achievements','achievements'],['🏆 Leaderboard','home']]},
    chat:{title:"Chats",sub:"Private and group conversations.",buttons:[['💬 Open Chat','chat'],['👥 Friends','friends'],['👨‍👩‍👧 Groups','groups'],['🔔 Notifications','notifications']]},
    friends:{title:"Friends",sub:"Add friends, check requests, and open private chats.",buttons:[['👥 All Friends','friends'],['➕ Search / Add Friend','friends'],['📩 Friend Requests','friends'],['💬 Open Chat','chat'],['🔔 Notifications','notifications'],['👤 Accounts / Login','accounts']]},
    groups:{title:"Groups",sub:"Create and manage group chats.",buttons:[['👨‍👩‍👧 My Groups','groups'],['💬 Group Chat','chat'],['👥 Friends','friends']]},
    trading:{title:"Trading",sub:"Send and respond to trade offers.",buttons:[['🔁 Trading Hub','trading'],['👥 Friends','friends'],['🔔 Notifications','notifications']]},
    shop:{title:"Shop",sub:"Spend coins on rewards.",buttons:[['🪙 Coin Shop','shop'],['🎁 Daily Rewards','rewards'],['🏅 Achievements','achievements']]},
    rewards:{title:"Rewards",sub:"Daily streaks and coins.",buttons:[['🎁 Daily Rewards','rewards'],['🪙 Shop','shop'],['🏅 Achievements','achievements']]},
    notifications:{title:"Notifications",sub:"Unread alerts and updates.",buttons:[['🔔 Notifications','notifications'],['💬 Chat','chat'],['👥 Friends','friends']]},
    admin:{title:"Admin",sub:"Owner and admin tools.",buttons:[['🛠 Admin Dashboard','admin'],['👤 Accounts','accounts'],['🔔 Reports','notifications'],['⭐ Credits','credits']]},
    settings:{title:"Settings",sub:"Theme, layout, and account options.",buttons:[['⚙ Settings','settings'],['👤 Accounts / Login','accounts'],['ℹ️ About','about'],['⭐ Credits','credits']]},
    achievements:{title:"Achievements",sub:"Titles and milestones.",buttons:[['🏅 Achievements','achievements'],['▶ Play Quiz','quiz']]},
    accounts:{title:"Accounts",sub:"Create, login, switch, or delete accounts.",buttons:[['👤 Accounts','accounts'],['⚙ Settings','settings']]},
    about:{title:"About",sub:"Game info and version notes.",buttons:[['ℹ️ About Game','about'],['⭐ Credits','credits'],['🏠 Home','home']]},
    credits:{title:"Credits",sub:"People behind the game.",buttons:[['⭐ Credits','credits'],['ℹ️ About','about'],['🏠 Home','home']]}
  };

  function ensureV2Pages(){
    const main = document.getElementById('main');
    if(!main || document.getElementById('v2AboutPage')) return;
    main.insertAdjacentHTML('beforeend', `
      <div id="v2AdminPage" class="page" style="display:none">
        <h2>Admin Dashboard 🛠</h2>
        <p>This area is prepared for Version 2.0 Owner/Admin controls.</p>
        <div class="v2WelcomeGrid">
          <div class="v2FeatureCard"><b>Protected Owner</b>The username <code>nags1479</code> cannot be deleted from the Accounts page.</div>
          <div class="v2FeatureCard"><b>Publishing Step</b>Before publishing, create/login as <code>nags1479</code>, then run the SQL below in Supabase.</div>
          <div class="v2FeatureCard"><b>Admins</b>Admins can later help review reports and manage safe spaces.</div>
          <div class="v2FeatureCard"><b>Status</b>UI ready. Backend permissions can be added next.</div>
        </div>
        <div class="settingBox" style="text-align:left">
          <h3>Owner SQL for Supabase</h3>
          <p class="smallText">Run this only when the profiles table has a <code>role</code> column.</p>
          <pre style="white-space:pre-wrap;background:#050505;color:#d8b4ff;padding:12px;border-radius:12px;overflow:auto">alter table profiles add column if not exists role text default 'Player';
update profiles set role = 'Owner' where username = 'nags1479';</pre>
        </div>
      </div>
      <div id="v2AboutPage" class="page" style="display:none">
        <h2>About Naagendra's Pokémon Quiz ℹ️</h2>
        <p>A fan-made Pokémon quiz game with accounts, XP, coins, streaks, achievements, friends, groups, chat, trading, notifications, and Pokédex collection.</p>
        <p class="smallText">Version 2.0 focuses on the new Teams-inspired workspace layout while keeping Version 1.0 features working.</p>
      </div>
      <div id="v2CreditsPage" class="page" style="display:none">
        <h2>Credits ⭐</h2>
        <p><b>Made by:</b> me, myself</p>
        <p><b>Special help:</b> ChatGPT</p>
        <p class="smallText">You can edit these credits anytime.</p>
      </div>`);
  }

  function hideV2Pages(){
    ['v2AdminPage','v2AboutPage','v2CreditsPage'].forEach(id=>{const el=document.getElementById(id); if(el) el.style.display='none';});
  }

  function hideAllPagesSafe(){
    if(typeof stopChatAutoRefresh === 'function') stopChatAutoRefresh();
    Object.values(pageMap).forEach(id=>{const el=document.getElementById(id); if(el) el.style.display='none';});
  }

  function updatePanel(section){
    const data = panelData[section] || panelData.home;
    document.getElementById('v2PanelTitle').innerText = data.title;
    document.getElementById('v2PanelSubtitle').innerText = data.sub;
    document.getElementById('v2PanelButtons').innerHTML = data.buttons.map(b=>`<button class="v2SideBtn" onclick="v2Go('${b[1]}')">${b[0]}</button>`).join('');
    document.querySelectorAll('.v2RailBtn').forEach(btn=>btn.classList.toggle('active', btn.dataset.v2 === section));
    const userText = document.getElementById('v2CurrentUserText');
    if(userText) userText.innerText = (typeof getDisplayNameWithRole === 'function' ? getDisplayNameWithRole() : (window.currentUser || localStorage.getItem('currentPokemonUser') || 'Guest'));
  }

  window.v2Go = async function(section){
    ensureV2Pages();
    hideAllPagesSafe();
    updatePanel(section);

    if(section === 'quiz' && typeof loadPokemon === 'function'){
      document.getElementById('screen').style.display = 'block';
      try{ await loadPokemon(); }catch(e){ console.error(e); }
      return;
    }
    if(section === 'chat'){
      if(typeof showChat === 'function'){ await showChat(); }
      hideV2Pages();
      updatePanel('chat');
      return;
    }
    if(section === 'friends' && typeof updateFriendsPage === 'function') updateFriendsPage();
    if(section === 'groups' && typeof updateGroupsPage === 'function') updateGroupsPage();
    if(section === 'achievements' && typeof updateAchievementsPage === 'function') updateAchievementsPage();
    if(section === 'rewards' && typeof updateDailyRewardsPage === 'function') updateDailyRewardsPage();
    if(section === 'trading' && typeof updateTradingPage === 'function') updateTradingPage();
    if(section === 'shop' && typeof updateShopPage === 'function') updateShopPage();
    if(section === 'notifications' && typeof loadNotifications === 'function') loadNotifications();
    if(section === 'accounts' && typeof updateAccountName === 'function') updateAccountName();

    const id = pageMap[section] || 'menuScreen';
    const el = document.getElementById(id);
    if(el) el.style.display = 'block';
  };

  ensureV2Pages();
  updatePanel('home');
})();

// ===== Next extracted script block =====

// ===== v2.4 Teams-style friends sidebar correction =====
(function(){
  const previousV2Go = window.v2Go;

  function safeText(value){
    if(typeof escapeHTML === 'function') return escapeHTML(value);
    return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function jsString(value){
    return String(value).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
  }

  async function getV2FriendNames(){
    const user = localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest';
    const database = (typeof db !== 'undefined') ? db : window.db;
    if(!database || user === 'Guest') return [];

    const { data, error } = await database
      .from('friendships')
      .select('user_a, user_b')
      .or(`user_a.eq.${user},user_b.eq.${user}`);

    if(error || !data) return [];
    return data.map(f => f.user_a === user ? f.user_b : f.user_a).filter(Boolean);
  }

  window.v2LoadFriendsIntoPanel = async function(){
    const title = document.getElementById('v2PanelTitle');
    const sub = document.getElementById('v2PanelSubtitle');
    const box = document.getElementById('v2PanelButtons');
    if(!title || !sub || !box) return;

    title.innerText = 'Friends';
    sub.innerText = 'Chats list. Manage requests in the main screen.';

    const user = localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest';

    if(user === 'Guest'){
      box.innerHTML = `
        <p class="v2Mini">Login first to see your friends list here.</p>
        <button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts</button>
      `;
      return;
    }

    box.innerHTML = '<p class="v2Mini">Loading friends...</p>';

    let names = [];
    try{ names = await getV2FriendNames(); }catch(error){ console.error(error); }

    if(!names.length){
      box.innerHTML = '<p class="v2Mini">No friends yet. Send friend requests from the main Friends page.</p>';
      return;
    }

    box.innerHTML = `
      <div class="v2FriendsPanel">
        ${names.map(name => `
          <button class="v2FriendLine" onclick="openPrivateChat('${jsString(name)}')">
            <span class="v2FriendName">👤 ${safeText(name)}</span>
          </button>
        `).join('')}
      </div>
    `;
  };

  window.v2Go = async function(section){
    if(typeof previousV2Go === 'function'){
      await previousV2Go(section);
    }

    // Keep the full Friends page in the main screen.
    // Only the left Teams-style panel changes into a friend-name list.
    if(section === 'friends'){
      const friendsPage = document.getElementById('friendsPage');
      if(friendsPage) friendsPage.style.display = 'block';
      if(typeof updateFriendsPage === 'function') updateFriendsPage();
      await window.v2LoadFriendsIntoPanel();
    }

    // Chat also gets the same Teams-style friend list in the side panel.
    if(section === 'chat'){
      await window.v2LoadFriendsIntoPanel();
      const title = document.getElementById('v2PanelTitle');
      const sub = document.getElementById('v2PanelSubtitle');
      if(title) title.innerText = 'Chats';
      if(sub) sub.innerText = 'Pick a friend to open a private chat.';
    }
  };
})();

// ===== Next extracted script block =====

// ===== v2.5 role permissions + richer Teams sidebars =====
(function(){
  const oldV2Go = window.v2Go;

  function safeText(value){
    if(typeof escapeHTML === 'function') return escapeHTML(value);
    return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function jsString(value){ return String(value).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
  function currentName(){ return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest'; }
  function roleNow(){ return (typeof getAccountRole === 'function') ? getAccountRole() : 'Player'; }
  function isStaff(){
    const role = roleNow();
    return role === 'Owner' || role === 'Admin';
  }
  function hideAllVisiblePages(){
    document.querySelectorAll('#main .page').forEach(p => p.style.display = 'none');
  }
  function ensureAccessDeniedPage(){
    const main = document.getElementById('main');
    if(!main || document.getElementById('v2AccessDeniedPage')) return;
    main.insertAdjacentHTML('beforeend', `
      <div id="v2AccessDeniedPage" class="page v2AccessDenied" style="display:none">
        <h2>Admin Access Blocked 🔒</h2>
        <p>This account is a <b>Player</b>, so it cannot open Owner/Admin tools.</p>
        <p class="smallText">Only <b>nags1479 (Owner)</b> or accounts promoted by the Owner can use this area.</p>
        <button onclick="v2Go('home')">Back to Home</button>
        <button onclick="v2Go('accounts')">Go to Accounts</button>
      </div>`);
  }
  function setPanel(title, sub, html){
    const t = document.getElementById('v2PanelTitle');
    const st = document.getElementById('v2PanelSubtitle');
    const box = document.getElementById('v2PanelButtons');
    if(t) t.innerText = title;
    if(st) st.innerText = sub;
    if(box) box.innerHTML = html;
  }

  async function friendNames(){
    const user = currentName();
    if(!db || user === 'Guest') return [];
    const { data, error } = await db.from('friendships').select('user_a, user_b').or(`user_a.eq.${user},user_b.eq.${user}`);
    if(error || !data) return [];
    return data.map(f => f.user_a === user ? f.user_b : f.user_a).filter(Boolean);
  }
  async function groupRows(){
    const user = currentName();
    if(!db || user === 'Guest') return [];
    const { data, error } = await db.from('groups').select('id, name, admin, members').contains('members', JSON.stringify([user]));
    if(error || !data) return [];
    return data;
  }

  async function renderTeamsFriendsPanel(){
    const user = currentName();
    if(user === 'Guest'){
      setPanel('Friends','Manage friends in the main screen.', `<button class="v2SideBtn" onclick="v2Go('accounts')">👤 Login first</button>`);
      return;
    }
    const names = await friendNames();
    setPanel('Friends','Names here are like Teams chat list. Requests stay in the main page.', `
      <button class="v2SideBtn" onclick="v2Go('friends')">➕ Add / Manage Friends</button>
      <div class="v2SideSectionTitle">Friends</div>
      ${names.length ? names.map(n => `<button class="v2FriendLine" onclick="openPrivateChat('${jsString(n)}')"><span class="v2FriendName">👤 ${safeText(n)}</span><span class="v2DotOffline">●</span></button>`).join('') : '<p class="v2TinyNote">No friends yet. Send requests from the main screen.</p>'}
    `);
  }

  async function renderTeamsGroupsPanel(){
    const rows = await groupRows();
    setPanel('Groups','Open group chats from this Teams-style list.', `
      <button class="v2SideBtn" onclick="v2Go('groups')">➕ Create / Manage Groups</button>
      <div class="v2SideSectionTitle">Your Groups</div>
      ${rows.length ? rows.map(g => `<button class="v2GroupLine" onclick="openGroupChat('${g.id}')"><span class="v2GroupName">👥 ${safeText(g.name || 'Group')}</span><span>${(g.members||[]).length}</span></button>`).join('') : '<p class="v2TinyNote">No groups yet. Create one in the main screen.</p>'}
    `);
  }

  function renderTradingPanel(){
    setPanel('Trading','Quick trade navigation.', `
      <button class="v2SideBtn" onclick="v2Go('trading')">🔁 Trading Hub</button>
      <button class="v2SideBtn" onclick="v2Go('friends')">👥 Choose Friend</button>
      <button class="v2SideBtn" onclick="v2Go('notifications')">🔔 Trade Alerts</button>
      <div class="v2TinyNote">Incoming and outgoing offers stay in the main screen.</div>
    `);
  }

  function renderAdminPanel(){
    const role = roleNow();
    setPanel('Admin','Owner/Admin tools only.', `
      <div class="v2TinyNote">Current role: <span class="v2RolePill">${safeText(role)}</span></div>
      ${isStaff() ? `<button class="v2SideBtn" onclick="v2Go('admin')">🛠 Admin Dashboard</button><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts</button>` : `<button class="v2SideBtn" onclick="v2Go('accounts')">👤 Switch to Owner</button><p class="v2TinyNote">Player accounts cannot access admin.</p>`}
    `);
  }

  window.v2Go = async function(section){
    ensureAccessDeniedPage();

    if(section === 'admin' && !isStaff()){
      hideAllVisiblePages();
      renderAdminPanel();
      const denied = document.getElementById('v2AccessDeniedPage');
      if(denied) denied.style.display = 'block';
      document.querySelectorAll('.v2RailBtn').forEach(btn=>btn.classList.toggle('active', btn.dataset.v2 === 'admin'));
      return;
    }

    if(typeof oldV2Go === 'function') await oldV2Go(section);

    if(section === 'friends' || section === 'chat') await renderTeamsFriendsPanel();
    if(section === 'groups') await renderTeamsGroupsPanel();
    if(section === 'trading') renderTradingPanel();
    if(section === 'admin') renderAdminPanel();
  };
})();

// ===== Next extracted script block =====

// ===== v2.6 hard role permissions + violet sidebar behavior =====
(function(){
  const OWNER = 'nags1479';
  const previousV2Go = window.v2Go;

  function me(){ return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest'; }
  function ownerName(name){ return String(name || '').toLowerCase() === OWNER.toLowerCase(); }
  function role(){
    try{
      if(ownerName(me())) return 'Owner';
      if(typeof getCurrentAccount === 'function'){
        const acc = getCurrentAccount();
        if(acc && acc.role) return acc.role;
      }
      if(window.myProfile && window.myProfile.role) return window.myProfile.role;
    }catch(e){}
    return 'Player';
  }
  function staff(){ const r = role(); return r === 'Owner' || r === 'Admin'; }
  function esc(v){
    if(typeof escapeHTML === 'function') return escapeHTML(v);
    return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function js(v){ return String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
  function setActive(section){ document.querySelectorAll('.v2RailBtn').forEach(btn=>btn.classList.toggle('active', btn.dataset.v2 === section)); }
  function hideMainPages(){
    if(typeof stopChatAutoRefresh === 'function') stopChatAutoRefresh();
    document.querySelectorAll('#main .page').forEach(p=>p.style.display='none');
  }
  function panel(title, sub, html){
    const t=document.getElementById('v2PanelTitle'), st=document.getElementById('v2PanelSubtitle'), b=document.getElementById('v2PanelButtons');
    if(t) t.innerText=title;
    if(st) st.innerText=sub;
    if(b) b.innerHTML=html;
    const u=document.getElementById('v2CurrentUserText');
    if(u) u.innerText = ownerName(me()) ? me() + ' (Owner)' : me() + (role() !== 'Player' ? ' (' + role() + ')' : '');
  }
  function ensureDenied(){
    const main=document.getElementById('main');
    if(!main || document.getElementById('v26DeniedPage')) return;
    main.insertAdjacentHTML('beforeend', `<div id="v26DeniedPage" class="page v2AccessDenied" style="display:none"><h2>Admin Access Blocked 🔒</h2><p>Your current role is <b>${esc(role())}</b>. Player accounts cannot open Admin tools.</p><p class="smallText">Only <b>nags1479 (Owner)</b> or accounts promoted by the Owner can access this page.</p><button onclick="v2Go('home')">Back to Home</button><button onclick="v2Go('accounts')">Go to Accounts</button></div>`);
  }
  async function names(){
    const user=me(); if(!db || user==='Guest') return [];
    const {data,error}=await db.from('friendships').select('user_a, user_b').or(`user_a.eq.${user},user_b.eq.${user}`);
    if(error||!data) return [];
    return data.map(f=>f.user_a===user?f.user_b:f.user_a).filter(Boolean);
  }
  async function groups(){
    const user=me(); if(!db || user==='Guest') return [];
    const {data,error}=await db.from('groups').select('id, name, members').contains('members', JSON.stringify([user]));
    if(error||!data) return [];
    return data;
  }
  async function friendsPanel(asChat=false){
    if(me()==='Guest'){
      panel(asChat?'Chats':'Friends','Login first to see your Teams-style friend list.', `<button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts / Login</button>`); return;
    }
    const list=await names();
    panel(asChat?'Chats':'Friends', asChat?'Pick a friend from the sidebar to chat.':'Friend request tools stay in the main screen.', `
      <button class="v2SideBtn" onclick="v2Go('friends')">➕ Add / Manage Friends</button>
      <div class="v2SideSectionTitle">Friends</div>
      ${list.length?list.map(n=>`<button class="v2FriendLine" onclick="openPrivateChat('${js(n)}')"><span class="v2FriendName">👤 ${esc(n)}</span><span class="v2FriendAction">Chat</span></button>`).join(''):'<p class="v2TinyNote">No friends yet. Use the main screen to send requests.</p>'}
    `);
  }
  async function groupsPanel(){
    const rows=await groups();
    panel('Groups','Create/manage groups in the main screen; open chats here.', `
      <button class="v2SideBtn" onclick="v2Go('groups')">➕ Create / Manage Groups</button>
      <div class="v2SideSectionTitle">Your Groups</div>
      ${rows.length?rows.map(g=>`<button class="v2GroupLine" onclick="openGroupChat('${g.id}')"><span class="v2GroupName">👥 ${esc(g.name||'Group')}</span><span>${(g.members||[]).length}</span></button>`).join(''):'<p class="v2TinyNote">No groups yet. Create one in the main screen.</p>'}
    `);
  }
  function adminPanel(){
    panel('Admin','Owner/Admin tools only.', `<div class="v2TinyNote">Current role: <span class="v2RolePill">${esc(role())}</span></div>${staff()?`<button class="v2SideBtn" onclick="v2Go('admin')">🛠 Admin Dashboard</button><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts</button>`:`<button class="v2SideBtn" onclick="v2Go('accounts')">👤 Switch to Owner</button><p class="v2TinyNote">Blocked for Player accounts.</p>`}`);
  }

  window.getAccountRole = role;
  window.getDisplayNameWithRole = function(){
    const n=me(); if(ownerName(n)) return n+' (Owner)';
    const r=role(); return r && r!=='Player' ? n+' ('+r+')' : n;
  };

  const oldDelete = window.deleteCurrentAccount;
  window.deleteCurrentAccount = async function(){
    if(ownerName(me())){ alert('Owner account cannot be deleted. This protects nags1479 from accidental deletion.'); return; }
    if(typeof oldDelete === 'function') return oldDelete();
  };

  window.v2Go = async function(section){
    ensureDenied();
    if(section === 'admin' && !staff()){
      hideMainPages(); setActive('admin'); adminPanel();
      const d=document.getElementById('v26DeniedPage'); if(d) d.style.display='block';
      return;
    }
    if(typeof previousV2Go === 'function') await previousV2Go(section);
    if(section === 'friends') await friendsPanel(false);
    if(section === 'chat') await friendsPanel(true);
    if(section === 'groups') await groupsPanel();
    if(section === 'admin') adminPanel();
  };

  setTimeout(()=>{
    const u=document.getElementById('v2CurrentUserText');
    if(u) u.innerText = window.getDisplayNameWithRole();
    if(me().toLowerCase() === OWNER){
      const delBtns=[...document.querySelectorAll('button')].filter(b=>/delete this account/i.test(b.textContent||''));
      delBtns.forEach(b=>{b.disabled=true;b.title='Owner account is protected';});
    }
  },500);
})();

// ===== Next extracted script block =====

(function(){
  const OWNER_USERNAME = 'nags1479';
  const previousV2Go27 = window.v2Go;

  function currentName27(){
    return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest';
  }
  function isOwnerName27(name){
    return String(name || '').toLowerCase() === OWNER_USERNAME.toLowerCase();
  }
  function role27(){
    const name = currentName27();
    if(isOwnerName27(name)) return 'Owner';
    try{
      if(typeof getCurrentAccount === 'function'){
        const acc = getCurrentAccount();
        if(acc && acc.role) return acc.role;
      }
      if(window.myProfile && window.myProfile.role) return window.myProfile.role;
    }catch(error){}
    return 'Player';
  }
  function isStaff27(){
    const r = role27();
    return r === 'Owner' || r === 'Admin';
  }
  function escape27(text){
    if(typeof escapeHTML === 'function') return escapeHTML(text);
    return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function displayName27(){
    const name = currentName27();
    if(name === 'Guest') return 'Guest';
    return name + ' (' + role27() + ')';
  }
  function hideDenied27(){
    ['v2AccessDeniedPage','v26DeniedPage','v27DeniedPage'].forEach(id => {
      const el = document.getElementById(id);
      if(el) el.style.display = 'none';
    });
  }
  function hideAllMainPages27(){
    if(typeof stopChatAutoRefresh === 'function') stopChatAutoRefresh();
    document.querySelectorAll('#main .page').forEach(p => p.style.display = 'none');
  }
  function setActive27(section){
    document.querySelectorAll('.v2RailBtn').forEach(btn => btn.classList.toggle('active', btn.dataset.v2 === section));
  }
  function updateUserText27(){
    ['v2CurrentUserText','currentAccountText','accountNameText'].forEach(id => {
      const el = document.getElementById(id);
      if(el) el.innerText = displayName27();
    });
    const panel = document.getElementById('v2PanelButtons');
    if(panel && document.querySelector('.v2RolePill')){
      document.querySelectorAll('.v2RolePill').forEach(pill => pill.innerText = role27());
    }
  }
  function ensureDenied27(){
    const main = document.getElementById('main');
    if(!main || document.getElementById('v27DeniedPage')) return;
    main.insertAdjacentHTML('beforeend', `
      <div id="v27DeniedPage" class="page v2AccessDenied" style="display:none">
        <h2>Admin Access Blocked 🔒</h2>
        <p>Your current role is <b id="v27DeniedRole">Player</b>. Player accounts cannot open Admin tools.</p>
        <p class="smallText">Only <b>nags1479 (Owner)</b> or accounts promoted by the Owner can access this page.</p>
        <button onclick="v2Go('home')">Back to Home</button>
        <button onclick="v2Go('accounts')">Go to Accounts</button>
      </div>`);
  }
  function renderAdminSide27(blocked){
    const title = document.getElementById('v2PanelTitle');
    const sub = document.getElementById('v2PanelSubtitle');
    const buttons = document.getElementById('v2PanelButtons');
    if(title) title.innerText = 'Admin';
    if(sub) sub.innerText = 'Owner/Admin tools only.';
    if(buttons){
      buttons.innerHTML = blocked
        ? `<div class="v2TinyNote">Current role: <span class="v2RolePill">${escape27(role27())}</span></div><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Switch Account</button><p class="v2TinyNote">Blocked for Player accounts.</p>`
        : `<div class="v2TinyNote">Current role: <span class="v2RolePill">${escape27(role27())}</span></div><button class="v2SideBtn" onclick="v2Go('admin')">🛠 Admin Dashboard</button><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts</button>`;
    }
    updateUserText27();
  }

  window.getAccountRole = role27;
  window.getDisplayNameWithRole = displayName27;

  const oldDelete27 = window.deleteCurrentAccount;
  window.deleteCurrentAccount = async function(){
    if(isOwnerName27(currentName27())){
      alert('Owner account cannot be deleted. This protects nags1479 from accidental deletion.');
      return;
    }
    return oldDelete27 ? oldDelete27() : undefined;
  };

  window.v2Go = async function(section){
    ensureDenied27();
    hideDenied27();

    if(section === 'admin'){
      setActive27('admin');
      renderAdminSide27(!isStaff27());
      if(!isStaff27()){
        hideAllMainPages27();
        const roleEl = document.getElementById('v27DeniedRole');
        if(roleEl) roleEl.innerText = role27();
        const denied = document.getElementById('v27DeniedPage');
        if(denied) denied.style.display = 'block';
        return;
      }
      // Staff/Owner: make sure old blocked cards are hidden after opening real admin.
      if(previousV2Go27) await previousV2Go27(section);
      hideDenied27();
      renderAdminSide27(false);
      const adminPage = document.getElementById('v2AdminPage');
      if(adminPage) adminPage.style.display = 'block';
      return;
    }

    if(previousV2Go27) await previousV2Go27(section);
    hideDenied27();
    updateUserText27();
  };

  const oldLogin27 = window.loginAccount;
  if(oldLogin27){
    window.loginAccount = async function(){
      const result = await oldLogin27.apply(this, arguments);
      hideDenied27();
      updateUserText27();
      return result;
    };
  }
  const oldLogout27 = window.logoutAccount;
  if(oldLogout27){
    window.logoutAccount = async function(){
      const result = await oldLogout27.apply(this, arguments);
      hideDenied27();
      updateUserText27();
      return result;
    };
  }

  setInterval(updateUserText27, 1500);
  setTimeout(updateUserText27, 300);
})();

// ===== Next extracted script block =====

(function(){
  const OWNER = 'nags1479';
  const oldGo = window.v2Go;

  function currentUserName(){
    return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest';
  }
  function ownerName(name){
    return String(name || '').toLowerCase() === OWNER.toLowerCase();
  }
  function currentRole(){
    const name = currentUserName();
    if(ownerName(name)) return 'Owner';
    try{
      if(typeof getCurrentAccount === 'function'){
        const acc = getCurrentAccount();
        if(acc && acc.role) return acc.role;
      }
      if(window.myProfile && window.myProfile.role) return window.myProfile.role;
    }catch(e){}
    return name === 'Guest' ? 'Guest' : 'Player';
  }
  function isStaff(){
    const r = currentRole();
    return r === 'Owner' || r === 'Admin';
  }
  function esc(v){
    if(typeof escapeHTML === 'function') return escapeHTML(v);
    return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function setActive(section){
    document.querySelectorAll('.v2RailBtn').forEach(btn => btn.classList.toggle('active', btn.dataset.v2 === section));
  }
  function hideDeniedCards(){
    ['v2AccessDeniedPage','v26DeniedPage','v27DeniedPage','v28DeniedPage'].forEach(id => {
      const el = document.getElementById(id);
      if(el) el.style.display = 'none';
    });
  }
  function hideAllPages(){
    if(typeof stopChatAutoRefresh === 'function') stopChatAutoRefresh();
    document.querySelectorAll('#main .page').forEach(p => p.style.display = 'none');
  }
  function ensureDenied(){
    const main = document.getElementById('main');
    if(!main || document.getElementById('v28DeniedPage')) return;
    main.insertAdjacentHTML('beforeend', `
      <div id="v28DeniedPage" class="page v2AccessDenied" style="display:none">
        <h2>Admin Access Blocked 🔒</h2>
        <p>Your current role is <b id="v28DeniedRole">Player</b>. Player accounts cannot open Admin tools.</p>
        <p class="smallText">Only <b>nags1479 (Owner)</b> or accounts promoted by the Owner can access this page.</p>
        <button onclick="v2Go('home')">Back to Home</button>
        <button onclick="v2Go('accounts')">Go to Accounts</button>
      </div>`);
  }
  function updateSidebar(blocked){
    const title = document.getElementById('v2PanelTitle');
    const sub = document.getElementById('v2PanelSubtitle');
    const box = document.getElementById('v2PanelButtons');
    if(title) title.innerText = 'Admin';
    if(sub) sub.innerText = 'Owner/Admin tools only.';
    if(box){
      box.innerHTML = blocked
        ? `<div class="v2TinyNote">Current role: <span class="v2RolePill">${esc(currentRole())}</span></div><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Switch Account</button><p class="v2TinyNote">Blocked for Player accounts.</p>`
        : `<div class="v2TinyNote">Current role: <span class="v2RolePill">${esc(currentRole())}</span></div><button class="v2SideBtn" onclick="v2Go('admin')">🛠 Admin Dashboard</button><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts</button>`;
    }
  }
  function showBlockedAdmin(){
    ensureDenied();
    hideAllPages();
    setActive('admin');
    updateSidebar(true);
    const roleEl = document.getElementById('v28DeniedRole');
    if(roleEl) roleEl.innerText = currentRole();
    const denied = document.getElementById('v28DeniedPage');
    if(denied) denied.style.display = 'block';
  }

  window.getAccountRole = currentRole;
  window.v2ShowBlockedAdmin = showBlockedAdmin;

  window.v2Go = async function(section){
    hideDeniedCards();
    if(section === 'admin'){
      if(!isStaff()){
        showBlockedAdmin();
        return;
      }
      if(oldGo) await oldGo(section);
      hideDeniedCards();
      updateSidebar(false);
      const adminPage = document.getElementById('v2AdminPage') || document.getElementById('adminPage');
      if(adminPage) adminPage.style.display = 'block';
      return;
    }
    if(oldGo) await oldGo(section);
    hideDeniedCards();
  };

  // Extra safety: catch Admin clicks before older inline handlers can run.
  document.addEventListener('click', function(e){
    const adminBtn = e.target.closest && e.target.closest('[data-v2="admin"]');
    if(adminBtn && !isStaff()){
      e.preventDefault();
      e.stopImmediatePropagation();
      showBlockedAdmin();
    }
  }, true);

  const oldDelete = window.deleteCurrentAccount;
  window.deleteCurrentAccount = async function(){
    if(ownerName(currentUserName())){
      alert('Owner account cannot be deleted. This protects nags1479 from accidental deletion.');
      return;
    }
    return oldDelete ? oldDelete.apply(this, arguments) : undefined;
  };
})();

// ===== Next extracted script block =====

// ===== v2.9 premium Teams sidebar + chat bubbles =====
(function(){
  const previousGo = window.v2Go;
  let friendCache = [];

  function user(){ return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest'; }
  function esc(v){ return (typeof escapeHTML === 'function') ? escapeHTML(v) : String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function js(v){ return String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
  function initial(name){ return esc(String(name || '?').trim().charAt(0).toUpperCase() || '?'); }
  function timeText(t){ try{ return t ? new Date(t).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : ''; }catch(e){ return ''; } }

   async function getFriendNames(){
    const database = (typeof db !== 'undefined') ? db : window.db;
    const me = user();
    if(!database || me === 'Guest') return [];
    const {data,error} = await database.from('friendships').select('user_a, user_b').or(`user_a.eq.${me},user_b.eq.${me}`);
    if(error || !data) return [];
    let names = data.map(f => f.user_a === me ? f.user_b : f.user_a).filter(Boolean);
    if(names.length){
      const {data: profs} = await database.from('profiles').select('username, is_banned').in('username', names);
      const bannedSet = new Set((profs || []).filter(p => p.is_banned).map(p => p.username));
      names = names.filter(n => !bannedSet.has(n));
    }
    try{ if(typeof refreshOnlineStatusCache === 'function') await refreshOnlineStatusCache(names); }catch(e){}
    return names.map(name => ({name, online: (typeof isUserOnline === 'function') ? isUserOnline(name) : false}));
  }

  function renderFriendRows(filter){
    const box = document.getElementById('v2PanelButtons');
    if(!box) return;
    const q = String(filter || '').toLowerCase();
    const list = friendCache.filter(f => f.name.toLowerCase().includes(q));
    const active = (typeof activeChatFriend !== 'undefined') ? activeChatFriend : '';
    const online = list.filter(f => f.online);
    const offline = list.filter(f => !f.online);
    function row(f){
      const isActive = active === f.name ? ' active' : '';
      return `<button class="v29FriendRow${isActive}" onclick="openPrivateChat('${js(f.name)}')"><span class="v29Avatar">${initial(f.name)}</span><span class="v29FriendMeta"><b>${esc(f.name)}</b><span>${f.online ? 'Online now' : 'Offline'}</span></span><span class="v29Dot ${f.online ? 'v29Online' : 'v29Offline'}">●</span></button>`;
    }
    const empty = `<div class="v29Empty">No friends found here. Use the main Friends page to add friends.</div>`;
    box.innerHTML = `
      <input class="v29Search" id="v29FriendSearch" placeholder="Search friends" oninput="v29FilterFriends(this.value)">
      <button class="v2SideBtn" onclick="v2Go('friends')">➕ Add / Manage Friends</button>
      ${online.length ? `<div class="v29Section">Online</div>${online.map(row).join('')}` : ''}
      ${offline.length ? `<div class="v29Section">Offline</div>${offline.map(row).join('')}` : ''}
      ${list.length ? '' : empty}
    `;
  }

  window.v29FilterFriends = renderFriendRows;

  window.v2LoadFriendsIntoPanel = async function(mode){
    const title = document.getElementById('v2PanelTitle');
    const sub = document.getElementById('v2PanelSubtitle');
    const box = document.getElementById('v2PanelButtons');
    if(!title || !sub || !box) return;
    title.innerText = mode === 'chat' ? 'Chats' : 'Friends';
    sub.innerText = mode === 'chat' ? 'Pick a friend to open private chat.' : 'Manage friends in main screen; chat names stay here.';
    if(user() === 'Guest'){
      box.innerHTML = `<div class="v29Empty">Login first to see friends.</div><button class="v2SideBtn" onclick="v2Go('accounts')">👤 Accounts</button>`;
      return;
    }
    box.innerHTML = '<div class="v29Empty">Loading friends...</div>';
    friendCache = await getFriendNames();
    renderFriendRows('');
  };

  window.v2Go = async function(section){
    if(previousGo) await previousGo(section);
    if(section === 'friends'){
      const friendsPage = document.getElementById('friendsPage');
      if(friendsPage) friendsPage.style.display = 'block';
      if(typeof updateFriendsPage === 'function') updateFriendsPage();
      await window.v2LoadFriendsIntoPanel('friends');
    }
    if(section === 'chat'){
      await window.v2LoadFriendsIntoPanel('chat');
    }
  };

  const oldOpen = window.openPrivateChat;
  if(oldOpen){
    window.openPrivateChat = async function(name){
      const result = await oldOpen.apply(this, arguments);
      setTimeout(()=>window.v2LoadFriendsIntoPanel('chat'), 150);
      return result;
    };
    try{ openPrivateChat = window.openPrivateChat; }catch(e){}
  }

  if(typeof loadPrivateChat === 'function'){
    loadPrivateChat = async function(){
      if(activeChatFriend === ''){
        const cm = document.getElementById('chatMessages');
        if(cm){ cm.classList.add('v29ChatBox'); cm.innerHTML = "<div class='v29Empty'>Open a friend chat from the Friends sidebar.</div>"; }
        return;
      }
      let me = getCurrentAccount ? getCurrentAccount() : null;
      if(!me || !(await isFriendWith(activeChatFriend))){
        const cm = document.getElementById('chatMessages');
        if(cm){ cm.classList.add('v29ChatBox'); cm.innerHTML = "<div class='v29Empty'>Open a friend chat from the Friends page.</div>"; }
        return;
      }
      let key = getChatKey(currentUser,activeChatFriend);
      let { data: messages, error } = await db.from('private_messages').select('id, from_username, text, created_at, deleted').eq('chat_key', key).order('created_at', { ascending: true });
      const cm = document.getElementById('chatMessages');
      if(!cm) return;
      cm.classList.add('v29ChatBox');
      if(error || !messages || messages.length === 0){ cm.innerHTML = "<div class='v29Empty'>No messages yet. Say hi!</div>"; return; }
      cm.innerHTML = messages.map(msg => {
        const mine = msg.from_username === currentUser;
        if(msg.deleted){
          return `<div class="v29MsgWrap ${mine ? 'me' : 'other'}"><div class="v29Bubble deletedMsg">Message deleted</div></div>`;
        }
        const sender = mine ? 'You' : msg.from_username;
        const body = (typeof renderChatText === 'function') ? renderChatText(msg.text) : esc(msg.text);
        return `<div class="v29MsgWrap ${mine ? 'me' : 'other'}"><div class="v29Sender">${esc(sender)}</div><div class="v29Bubble">${body}</div><div class="v29Time">${timeText(msg.created_at)}</div>${mine ? `<button class="deleteMsgBtn" onclick="deletePrivateMessage('${msg.id}')">Delete</button>` : ''}</div>`;
      }).join('');
      cm.scrollTop = cm.scrollHeight;
      if(typeof markPrivateChatRead === 'function') markPrivateChatRead();
    };
    window.loadPrivateChat = loadPrivateChat;
  }
})();

// ===== Next extracted script block =====

// ===== v3.0 group Teams sidebar, profile page, and toast layer =====
(function(){
  const previousGo = window.v2Go;
  let groupCache = [];

  function me(){ return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest'; }
  function esc(v){ return (typeof escapeHTML === 'function') ? escapeHTML(v) : String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function js(v){ return String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
  function role(){ try{ return (typeof getAccountRole === 'function') ? getAccountRole() : (me().toLowerCase()==='nags1479'?'Owner':'Player'); }catch(e){ return 'Player'; } }
  function initial(name){ return esc(String(name || '?').trim().charAt(0).toUpperCase() || '?'); }
  function setPanel(title, sub, html){
    const t=document.getElementById('v2PanelTitle'), st=document.getElementById('v2PanelSubtitle'), box=document.getElementById('v2PanelButtons');
    if(t) t.innerText=title; if(st) st.innerText=sub; if(box) box.innerHTML=html;
  }
  function setActive(section){ document.querySelectorAll('.v2RailBtn').forEach(btn=>btn.classList.toggle('active', btn.dataset.v2===section)); }

  window.v30Toast = function(title, msg){
    let box = document.getElementById('v30ToastBox');
    if(!box){ document.body.insertAdjacentHTML('beforeend','<div id="v30ToastBox"></div>'); box=document.getElementById('v30ToastBox'); }
    const id='toast'+Date.now()+Math.floor(Math.random()*999);
    box.insertAdjacentHTML('beforeend', `<div class="v30Toast" id="${id}"><b>${esc(title)}</b><small>${esc(msg || '')}</small></div>`);
    setTimeout(()=>{ const el=document.getElementById(id); if(el) el.remove(); }, 2600);
  };

  function ensureProfilePage(){
    const main=document.getElementById('main');
    if(!main || document.getElementById('v30ProfilePage')) return;
    main.insertAdjacentHTML('beforeend', `
      <div id="v30ProfilePage" class="page" style="display:none">
        <div class="v30ProfileHeader">
          <div class="v30ProfileAvatar" id="v30ProfileAvatar">?</div>
          <div class="v30ProfileName">
            <h2 id="v30ProfileUsername">Guest</h2>
            <span class="v30RoleBadge" id="v30ProfileRole">Guest</span>
          </div>
        </div>
        <div class="v30StatsGrid">
          <div class="v30Stat"><b id="v30ProfileLevel">1</b><span>Level</span></div>
          <div class="v30Stat"><b id="v30ProfileXP">0%</b><span>XP Progress</span></div>
          <div class="v30Stat"><b id="v30ProfileCoins">0</b><span>Coins</span></div>
          <div class="v30Stat"><b id="v30ProfileStreak">0</b><span>Daily Streak</span></div>
          <div class="v30Stat"><b id="v30ProfileScore">0</b><span>Score</span></div>
          <div class="v30Stat"><b id="v30ProfileCollection">0</b><span>Pokémon Collected</span></div>
        </div>
        <div class="v30ProfileActions">
          <button onclick="v2Go('accounts')">👤 Account Settings</button>
          <button onclick="v2Go('achievements')">🏅 Achievements</button>
          <button onclick="v2Go('friends')">👥 Friends</button>
        </div>
        <p class="v30Note">Profile page is UI-ready. Later we can add avatar upload, status, and public profile cards.</p>
      </div>`);
  }

  function ensureProfileRail(){
    if(document.querySelector('[data-v2="profile"]')) return;
    const accountBtn=document.querySelector('[data-v2="accounts"]');
    if(accountBtn){ accountBtn.insertAdjacentHTML('afterend', `<div class="v2RailBtn" data-v2="profile" title="Profile" onclick="v2Go('profile')">🪪<span class="v2RailLabel">Profile</span></div>`); }
  }

  function hideAllPages(){ if(typeof stopChatAutoRefresh==='function') stopChatAutoRefresh(); document.querySelectorAll('#main .page').forEach(p=>p.style.display='none'); }

  function updateProfilePage(){
    ensureProfilePage();
    const name=me();
    const coll=(typeof collection!=='undefined' && Array.isArray(collection)) ? collection : [];
    const values={
      v30ProfileAvatar: initial(name),
      v30ProfileUsername: name,
      v30ProfileRole: name==='Guest' ? 'Guest' : role(),
      v30ProfileLevel: (typeof level!=='undefined'?level:1),
      v30ProfileXP: (typeof xp!=='undefined'?xp:0)+'%',
      v30ProfileCoins: (typeof coins!=='undefined'?coins:0),
      v30ProfileStreak: (typeof dailyStreak!=='undefined'?dailyStreak:0),
      v30ProfileScore: (typeof score!=='undefined'?score:0),
      v30ProfileCollection: coll.length
    };
    Object.entries(values).forEach(([id,val])=>{ const el=document.getElementById(id); if(el) el.innerText=val; });
  }

  async function getGroups(){
    const database=(typeof db!=='undefined')?db:window.db;
    const user=me();
    if(!database || user==='Guest') return [];
    const {data,error}=await database.from('groups').select('id, name, admin, members').contains('members', JSON.stringify([user]));
    if(error || !data) return [];
    return data.map(g=>({id:g.id, name:g.name||'Group', admin:g.admin, count:(g.members||[]).length}));
  }

  function renderGroupRows(filter){
    const q=String(filter||'').toLowerCase();
    const list=groupCache.filter(g=>g.name.toLowerCase().includes(q));
    const active=(typeof activeGroupId!=='undefined') ? activeGroupId : '';
    const rows=list.map(g=>`<button class="v30GroupRow${String(active)===String(g.id)?' active':''}" onclick="openGroupChat('${js(g.id)}')"><span class="v30GroupIcon">${initial(g.name)}</span><span class="v30GroupMeta"><b>${esc(g.name)}</b><span>${g.admin===me()?'You are admin':'Group chat'}</span></span><span class="v30Count">${g.count} 👥</span></button>`).join('');
    const box=document.getElementById('v2PanelButtons');
    if(box){
      box.innerHTML=`
        <input class="v30GroupSearch" placeholder="Search groups" oninput="v30FilterGroups(this.value)">
        <button class="v2SideBtn" onclick="v2Go('groups')">➕ Create / Manage Groups</button>
        <div class="v29Section">Your Groups</div>
        ${rows || '<div class="v29Empty">No groups found. Create one in the main Groups page.</div>'}
      `;
    }
  }

  window.v30FilterGroups = renderGroupRows;

  async function loadGroupsPanel(){
    setPanel('Groups','Search groups here; create and manage them in the main screen.', '<div class="v29Empty">Loading groups...</div>');
    if(me()==='Guest'){
      setPanel('Groups','Login first to see group chats.', '<div class="v29Empty">Login first to see groups.</div><button class="v2SideBtn" onclick="v2Go(\'accounts\')">👤 Accounts</button>');
      return;
    }
    groupCache=await getGroups();
    renderGroupRows('');
  }

  function profilePanel(){
    setPanel('Profile','Your trainer summary.', `
      <button class="v2SideBtn" onclick="v2Go('profile')">🪪 View Profile</button>
      <button class="v2SideBtn" onclick="v2Go('accounts')">👤 Account Settings</button>
      <button class="v2SideBtn" onclick="v2Go('achievements')">🏅 Titles</button>
      <button class="v2SideBtn" onclick="v2Go('shop')">🪙 Shop</button>
      <div class="v2TinyNote">Current: <span class="v2RolePill">${esc(me()==='Guest'?'Guest':role())}</span></div>
    `);
  }

  window.v2Go = async function(section){
    ensureProfileRail(); ensureProfilePage();
    if(section==='profile'){
      hideAllPages(); setActive('profile'); profilePanel(); updateProfilePage();
      const p=document.getElementById('v30ProfilePage'); if(p) p.style.display='block';
      return;
    }
    const profilePageBefore = document.getElementById('v30ProfilePage');
    if(profilePageBefore) profilePageBefore.style.display = 'none';
    if(previousGo) await previousGo(section);
    const profilePageAfter = document.getElementById('v30ProfilePage');
    if(profilePageAfter && section !== 'profile') profilePageAfter.style.display = 'none';
    if(section==='groups'){
      const groupsPage=document.getElementById('groupsPage'); if(groupsPage) groupsPage.style.display='block';
      if(typeof updateGroupsPage==='function') updateGroupsPage();
      await loadGroupsPanel();
    }
    if(section==='accounts'){
      const old=document.getElementById('v2PanelButtons');
      if(old){ old.insertAdjacentHTML('beforeend','<button class="v2SideBtn" onclick="v2Go(\'profile\')">🪪 Profile Summary</button>'); }
    }
  };

  const oldOpenGroup=window.openGroupChat;
  if(oldOpenGroup){
    window.openGroupChat=async function(id){
      const result=await oldOpenGroup.apply(this, arguments);
      setTimeout(()=>loadGroupsPanel(),180);
      return result;
    };
    try{ openGroupChat=window.openGroupChat; }catch(e){}
  }

  // Tiny toast upgrades for common actions, without changing original logic.
  ['sendFriendRequest','sendTradeOffer','claimDailyReward'].forEach(fn=>{
    const old=window[fn];
    if(typeof old==='function'){
      window[fn]=async function(){ const res=await old.apply(this, arguments); const label={sendFriendRequest:'Friend request checked',sendTradeOffer:'Trade offer checked',claimDailyReward:'Daily reward checked'}[fn]; window.v30Toast('Done', label); return res; };
      try{ eval(fn+' = window[fn]'); }catch(e){}
    }
  });

  setTimeout(()=>{ ensureProfileRail(); ensureProfilePage(); },300);
})();

// ===== Next extracted script block =====

// ===== v3.1 profile cleanup guard =====
(function(){
  const oldHide = window.hideAllMainScreens;
  if(typeof oldHide === 'function'){
    window.hideAllMainScreens = function(){
      const result = oldHide.apply(this, arguments);
      const p = document.getElementById('v30ProfilePage');
      if(p) p.style.display = 'none';
      return result;
    };
    try{ hideAllMainScreens = window.hideAllMainScreens; }catch(e){}
  }
})();

// ===== Next extracted script block =====

/* ===== v4.0 Sidebar Engine + hard page cleanup ===== */
(function(){
  const oldV2Go = window.v2Go;
  let v40LastGroupsSignature = '';
  let v40GroupCache = [];

  function esc(v){
    if(typeof escapeHTML === 'function') return escapeHTML(v);
    return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function js(v){ return String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
  function me(){ return localStorage.getItem('currentPokemonUser') || window.currentUser || 'Guest'; }
  function initial(name){ return esc(String(name || '?').trim().charAt(0).toUpperCase() || '?'); }

  function hideProfileHard(){
    const p = document.getElementById('v30ProfilePage');
    if(p) p.style.display = 'none';
  }

  function hideEveryPageHard(){
    if(typeof stopChatAutoRefresh === 'function') stopChatAutoRefresh();
    document.querySelectorAll('#main .page').forEach(p => p.style.display = 'none');
  }

  function setPanel(title, subtitle, html){
    const t = document.getElementById('v2PanelTitle');
    const st = document.getElementById('v2PanelSubtitle');
    const box = document.getElementById('v2PanelButtons');
    if(t) t.innerText = title;
    if(st) st.innerText = subtitle || '';
    if(box){
      box.classList.remove('v40PanelFade');
      box.innerHTML = html || '';
      void box.offsetWidth;
      box.classList.add('v40PanelFade');
    }
  }

  function setActive(section){
    document.querySelectorAll('.v2RailBtn').forEach(btn => btn.classList.toggle('active', btn.dataset.v2 === section));
  }

  async function fetchGroupsOnce(){
    const database = (typeof db !== 'undefined') ? db : window.db;
    const user = me();
    if(!database || user === 'Guest') return [];
    try{
      const {data,error} = await database.from('groups').select('id, name, admin, members').contains('members', JSON.stringify([user]));
      if(error || !data) return [];
      return data.map(g => ({id:g.id, name:g.name || 'Group', admin:g.admin, count:(g.members || []).length}));
    }catch(e){ return []; }
  }

  function groupsSignature(groups){
    return groups.map(g => `${g.id}:${g.name}:${g.count}:${g.admin}`).join('|');
  }

  function renderGroups(filter){
    const q = String(filter || '').toLowerCase();
    const active = (typeof activeGroupId !== 'undefined') ? String(activeGroupId) : '';
    const list = v40GroupCache.filter(g => String(g.name).toLowerCase().includes(q));
    const rows = list.map(g => `
      <button class="v30GroupRow${String(g.id)===active?' active':''}" onclick="openGroupChat('${js(g.id)}')">
        <span class="v30GroupIcon">${initial(g.name)}</span>
        <span class="v30GroupMeta"><b>${esc(g.name)}</b><span>${g.admin===me()?'You are admin':'Group chat'}</span></span>
        <span class="v30Count">${g.count} 👥</span>
      </button>`).join('');
    setPanel('Groups','Search groups here; create and manage them in the main screen.', `
      <input class="v40SearchBox" id="v40GroupSearch" placeholder="Search groups" oninput="v40FilterGroups(this.value)" autocomplete="off">
      <button class="v2SideBtn" onclick="v2Go('groups')">➕ Create / Manage Groups</button>
      <div class="v40SectionTitle">Your Groups</div>
      ${rows || '<div class="v29Empty">No groups found. Create one in the main Groups page.</div>'}
    `);
    const inp = document.getElementById('v40GroupSearch');
    if(inp){ inp.value = filter || ''; inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }

  window.v40FilterGroups = function(value){ renderGroups(value); };

  async function groupsPanel(){
    if(me() === 'Guest'){
      setPanel('Groups','Login first to see group chats.', '<div class="v29Empty">Login first to see groups.</div><button class="v2SideBtn" onclick="v2Go(\'accounts\')">👤 Accounts</button>');
      return;
    }
    setPanel('Groups','Loading your group chats...', '<div class="v29Empty">Loading groups...</div>');
    const groups = await fetchGroupsOnce();
    const sig = groupsSignature(groups);
    v40GroupCache = groups;
    v40LastGroupsSignature = sig;
    renderGroups('');
  }

  function simpleProfilePanel(){
    let roleText = 'Guest';
    try{ roleText = me()==='Guest' ? 'Guest' : (typeof getAccountRole === 'function' ? getAccountRole() : (me().toLowerCase()==='nags1479' ? 'Owner' : 'Player')); }catch(e){}
    setPanel('Profile','Your trainer summary.', `
      <button class="v2SideBtn" onclick="v2Go('profile')">🪪 View Profile</button>
      <button class="v2SideBtn" onclick="v2Go('accounts')">👤 Account Settings</button>
      <button class="v2SideBtn" onclick="v2Go('achievements')">🏅 Titles</button>
      <div class="v2TinyNote">Current: <span class="v2RolePill">${esc(roleText)}</span></div>
    `);
  }

  function showProfileOnly(){
    hideEveryPageHard();
    setActive('profile');
    simpleProfilePanel();
    if(typeof updateProfilePage === 'function') updateProfilePage();
    const p = document.getElementById('v30ProfilePage');
    if(p) p.style.display = 'block';
  }

  window.v2Go = async function(section){
    if(section !== 'profile') hideProfileHard();

    if(section === 'profile'){
      showProfileOnly();
      return;
    }

    if(section === 'groups'){
      hideProfileHard();
      if(oldV2Go) await oldV2Go(section);
      hideProfileHard();
      const gp = document.getElementById('groupsPage');
      if(gp) gp.style.display = 'block';
      if(typeof updateGroupsPage === 'function') updateGroupsPage();
      await groupsPanel();
      return;
    }

    if(oldV2Go) await oldV2Go(section);
    hideProfileHard();
  };

  const oldOpenGroup = window.openGroupChat;
  if(oldOpenGroup){
    window.openGroupChat = async function(id){
      hideProfileHard();
      const result = await oldOpenGroup.apply(this, arguments);
      // redraw once after the chat opens, but do not constantly flicker while typing/searching
      setTimeout(async()=>{
        const fresh = await fetchGroupsOnce();
        const sig = groupsSignature(fresh);
        if(sig !== v40LastGroupsSignature){ v40GroupCache = fresh; v40LastGroupsSignature = sig; renderGroups(''); }
      }, 250);
      return result;
    };
    try{ openGroupChat = window.openGroupChat; }catch(e){}
  }

  // Extra safety: whenever an old show function is called directly, hide profile first.
  ['showMenu','showQuiz','showSettings','showAccounts','showFriends','showGroups','showAchievements','showDailyRewards','showShop','showTrading','showNotifications','showChat'].forEach(fn=>{
    const old = window[fn];
    if(typeof old === 'function'){
      window[fn] = function(){ hideProfileHard(); return old.apply(this, arguments); };
      try{ eval(fn + ' = window[fn]'); }catch(e){}
    }
  });
})();

// ===== Next extracted script block =====

/* ===== v4.1 Profile Account Sync + Page Manager Patch ===== */
(function(){
  const previousV2Go = window.v2Go;

  function esc(v){
    if(typeof escapeHTML === 'function') return escapeHTML(v);
    return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function currentName(){
    try{
      if(typeof getDisplayName === 'function'){
        const n = getDisplayName();
        if(n && n !== 'Guest') return n;
      }
    }catch(e){}

    try{
      if(typeof currentUser !== 'undefined' && currentUser) return currentUser;
    }catch(e){}

    return localStorage.getItem('currentPokemonUser') || 'Guest';
  }

  function currentRole(){
    const name = currentName();
    if(!name || name === 'Guest') return 'Guest';

    try{
      if(typeof getAccountRole === 'function') return getAccountRole();
    }catch(e){}

    try{
      if(typeof myProfile !== 'undefined' && myProfile && myProfile.role) return myProfile.role;
    }catch(e){}

    return String(name).toLowerCase() === 'nags1479' ? 'Owner' : 'Player';
  }

  function currentCollection(){
    try{
      if(typeof collection !== 'undefined' && Array.isArray(collection)) return collection;
    }catch(e){}
    return [];
  }

  function initial(name){
    return String(name || '?').trim().charAt(0).toUpperCase() || '?';
  }

  function ensureProfilePageV41(){
    if(typeof ensureProfilePage === 'function') ensureProfilePage();

    const main = document.getElementById('main');
    if(!main || document.getElementById('v30ProfilePage')) return;

    main.insertAdjacentHTML('beforeend', `
      <div id="v30ProfilePage" class="page" style="display:none">
        <div class="v30ProfileHeader">
          <div class="v30ProfileAvatar" id="v30ProfileAvatar">?</div>
          <div class="v30ProfileName">
            <h2 id="v30ProfileUsername">Guest</h2>
            <span class="v30RoleBadge" id="v30ProfileRole">Guest</span>
          </div>
        </div>
        <div class="v30StatsGrid">
          <div class="v30Stat"><b id="v30ProfileLevel">1</b><span>Level</span></div>
          <div class="v30Stat"><b id="v30ProfileXP">0%</b><span>XP Progress</span></div>
          <div class="v30Stat"><b id="v30ProfileCoins">0</b><span>Coins</span></div>
          <div class="v30Stat"><b id="v30ProfileStreak">0</b><span>Daily Streak</span></div>
          <div class="v30Stat"><b id="v30ProfileScore">0</b><span>Score</span></div>
          <div class="v30Stat"><b id="v30ProfileCollection">0</b><span>Pokémon Collected</span></div>
        </div>
        <div class="v30ProfileActions">
          <button onclick="v2Go('accounts')">👤 Account Settings</button>
          <button onclick="v2Go('achievements')">🏅 Achievements</button>
          <button onclick="v2Go('friends')">👥 Friends</button>
        </div>
        <p class="v41ProfileFixNote">Profile now syncs from the active logged-in account.</p>
      </div>`);
  }

  function hideEveryPage(){
    if(typeof stopChatAutoRefresh === 'function') stopChatAutoRefresh();
    document.querySelectorAll('#main .page').forEach(p => p.style.display = 'none');
  }

  function setRailActive(section){
    document.querySelectorAll('.v2RailBtn').forEach(btn => btn.classList.toggle('active', btn.dataset.v2 === section));
  }

  function setPanel(title, subtitle, html){
    const t = document.getElementById('v2PanelTitle');
    const st = document.getElementById('v2PanelSubtitle');
    const box = document.getElementById('v2PanelButtons');
    if(t) t.innerText = title;
    if(st) st.innerText = subtitle || '';
    if(box) box.innerHTML = html || '';
  }

  window.updateProfilePage = function(){
    ensureProfilePageV41();

    const name = currentName();
    const role = currentRole();
    const coll = currentCollection();

    const values = {
      v30ProfileAvatar: initial(name),
      v30ProfileUsername: name || 'Guest',
      v30ProfileRole: role,
      v30ProfileLevel: (typeof level !== 'undefined' ? level : 1),
      v30ProfileXP: (typeof xp !== 'undefined' ? xp : 0) + '%',
      v30ProfileCoins: (typeof coins !== 'undefined' ? coins : 0),
      v30ProfileStreak: (typeof dailyStreak !== 'undefined' ? dailyStreak : 0),
      v30ProfileScore: (typeof score !== 'undefined' ? score : 0),
      v30ProfileCollection: coll.length
    };

    Object.entries(values).forEach(([id,val]) => {
      const el = document.getElementById(id);
      if(el) el.innerText = val;
    });
  };

  function openProfilePage(){
    ensureProfilePageV41();
    hideEveryPage();
    setRailActive('profile');
    const name = currentName();
    const role = currentRole();

    setPanel('Profile','Your trainer summary.', `
      <button class="v2SideBtn" onclick="v2Go('profile')">🪪 View Profile</button>
      <button class="v2SideBtn" onclick="v2Go('accounts')">👤 Account Settings</button>
      <button class="v2SideBtn" onclick="v2Go('achievements')">🏅 Titles</button>
      <button class="v2SideBtn" onclick="v2Go('friends')">👥 Friends</button>
      <div class="v2TinyNote">Current: <b>${esc(name)}</b><br>Role: <span class="v2RolePill">${esc(role)}</span></div>
    `);

    window.updateProfilePage();
    const p = document.getElementById('v30ProfilePage');
    if(p) p.style.display = 'block';
  }

  window.v2Go = async function(section){
    if(section === 'profile'){
      openProfilePage();
      return;
    }

    const p = document.getElementById('v30ProfilePage');
    if(p) p.style.display = 'none';

    if(previousV2Go) await previousV2Go(section);

    const p2 = document.getElementById('v30ProfilePage');
    if(p2 && section !== 'profile') p2.style.display = 'none';
  };

  ['loginAccount','logoutAccount','loadGameData','saveGameData'].forEach(fn => {
    const old = window[fn];
    if(typeof old === 'function'){
      window[fn] = async function(){
        const result = await old.apply(this, arguments);
        const p = document.getElementById('v30ProfilePage');
        if(p && p.style.display === 'block') window.updateProfilePage();
        return result;
      };
      try{ eval(fn + ' = window[fn]'); }catch(e){}
    }
  });

  setTimeout(() => {
    ensureProfilePageV41();
    const p = document.getElementById('v30ProfilePage');
    if(p && p.style.display === 'block') window.updateProfilePage();
  }, 300);
})();

// ===== Next extracted script block =====

/* ===== v4.2 Premium UI behavior: toast, polished chat rendering, safer profile refresh ===== */
(function(){
  function esc(v){
    if(typeof escapeHTML === 'function') return escapeHTML(v);
    return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function renderText(v){
    if(typeof renderChatText === 'function') return renderChatText(v);
    return esc(v);
  }
  function me(){
    try{ if(typeof getDisplayName === 'function') return getDisplayName(); }catch(e){}
    try{ if(typeof currentUser !== 'undefined' && currentUser) return currentUser; }catch(e){}
    return localStorage.getItem('currentPokemonUser') || 'Guest';
  }
  function timeText(value){
    if(!value) return '';
    try{ return new Date(value).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}); }catch(e){ return ''; }
  }

  window.v42Toast = function(title,msg,type){
    let box=document.getElementById('v42ToastBox');
    if(!box){ document.body.insertAdjacentHTML('beforeend','<div id="v42ToastBox"></div>'); box=document.getElementById('v42ToastBox'); }
    const id='v42t'+Date.now()+Math.floor(Math.random()*999);
    const icon = type==='error'?'⚠️':type==='success'?'✅':type==='chat'?'💬':'✨';
    box.insertAdjacentHTML('beforeend',`<div class="v42Toast" id="${id}"><b>${icon} ${esc(title)}</b><small>${esc(msg||'')}</small></div>`);
    setTimeout(()=>{ const el=document.getElementById(id); if(el){ el.classList.add('out'); setTimeout(()=>el.remove(),220); } },2800);
  };

  // Make old v30Toast use the newer toast style too.
  window.v30Toast = function(title,msg){ window.v42Toast(title,msg,'success'); };

  function bubbleHTML(sender,text,createdAt,deleted,isSystem,messageId,isGroup){
    const mine = sender === me();
    const t = timeText(createdAt);
    if(isSystem){ return `<div class="v42System">${renderText(text)} ${t?`<span class="v42Time">${t}</span>`:''}</div>`; }
    if(deleted){ return `<div class="v42System">${esc(sender || 'Someone')} deleted this message ${t?`<span class="v42Time">${t}</span>`:''}</div>`; }
    const deleteBtn = mine && messageId ? `<button class="deleteMsgBtn" onclick="${isGroup?'deleteGroupMessage':'deletePrivateMessage'}('${String(messageId).replace(/'/g,"\\'")}')">Delete</button>` : '';
    return `<div class="v42BubbleWrap ${mine?'mine':'other'}"><div class="v42Bubble"><span class="v42Sender">${mine?'You':esc(sender)}</span>${renderText(text)}${t?`<span class="v42Time">${t}</span>`:''}${deleteBtn}</div></div>`;
  }

  // Override private chat display only; sending and database logic stay untouched.
  const oldPrivate = window.loadPrivateChat;
  if(typeof oldPrivate === 'function'){
    window.loadPrivateChat = async function(){
      try{
        if(typeof activeChatFriend === 'undefined' || activeChatFriend === ''){
          document.getElementById('chatMessages').innerHTML = '<div class="v42System">Open a friend chat from the Friends page.</div>';
          return;
        }
        let ok=true;
        if(typeof getCurrentAccount === 'function' && !getCurrentAccount()) ok=false;
        if(typeof isFriendWith === 'function' && !(await isFriendWith(activeChatFriend))) ok=false;
        if(!ok){ document.getElementById('chatMessages').innerHTML = '<div class="v42System">Open a friend chat from the Friends page.</div>'; return; }
        const database = (typeof db !== 'undefined') ? db : window.db;
        const key = (typeof getChatKey === 'function') ? getChatKey(me(),activeChatFriend) : [me(),activeChatFriend].sort().join('_');
        const {data:messages,error} = await database.from('private_messages').select('id, from_username, text, created_at, deleted').eq('chat_key',key).order('created_at',{ascending:true});
        const box=document.getElementById('chatMessages');
        if(error || !messages || messages.length===0){ box.innerHTML='<div class="v42System">No messages yet. Say hi!</div>'; return; }
        box.innerHTML = messages.map(m=>bubbleHTML(m.from_username,m.text,m.created_at,m.deleted,false,m.id,false)).join('');
        box.scrollTop = box.scrollHeight;
        if(typeof markPrivateChatRead === 'function') markPrivateChatRead();
      }catch(e){
        return oldPrivate.apply(this, arguments);
      }
    };
    try{ loadPrivateChat = window.loadPrivateChat; }catch(e){}
  }

  const oldGroup = window.loadGroupChat;
  if(typeof oldGroup === 'function'){
    window.loadGroupChat = async function(){
      try{
        if(typeof activeGroupId === 'undefined' || activeGroupId === ''){
          document.getElementById('chatMessages').innerHTML = '<div class="v42System">Open a group from the Groups page.</div>';
          return;
        }
        const database = (typeof db !== 'undefined') ? db : window.db;
        const {data:messages,error} = await database.from('group_messages').select('id, from_username, text, created_at, deleted, is_system').eq('group_id',activeGroupId).order('created_at',{ascending:true});
        const box=document.getElementById('chatMessages');
        if(error || !messages || messages.length===0){ box.innerHTML='<div class="v42System">No messages yet. Say hi!</div>'; return; }
        box.innerHTML = messages.map(m=>bubbleHTML(m.from_username || 'System',m.text,m.created_at,m.deleted,m.is_system,m.id,true)).join('');
        box.scrollTop = box.scrollHeight;
        if(typeof markGroupChatRead === 'function') markGroupChatRead();
      }catch(e){
        return oldGroup.apply(this, arguments);
      }
    };
    try{ loadGroupChat = window.loadGroupChat; }catch(e){}
  }

  // Toasts for message functions in the app without changing validation logic.
  ['showAccountMsg','showFriendMsg','showGroupMsg'].forEach(fn=>{
    const old=window[fn];
    if(typeof old==='function'){
      window[fn]=function(text){
        const res=old.apply(this,arguments);
        const clean=String(text||'');
        if(clean && !/loading|checking|login first/i.test(clean)){
          const isErr=/wrong|error|blocked|cannot|not found|failed|invalid/i.test(clean);
          window.v42Toast(fn.replace('show','').replace('Msg',''), clean, isErr?'error':'success');
        }
        return res;
      };
      try{ eval(fn+' = window[fn]'); }catch(e){}
    }
  });

  // Refresh profile stats live when opened.
  const oldV2 = window.v2Go;
  if(typeof oldV2 === 'function'){
    window.v2Go = async function(section){
      const res = await oldV2.apply(this, arguments);
      if(section === 'profile' && typeof updateProfilePage === 'function') updateProfilePage();
      return res;
    };
    try{ v2Go = window.v2Go; }catch(e){}
  }

  setTimeout(()=>window.v42Toast('v4.2 ready','Premium UI polish loaded.','success'),500);
})();

// ===== Next extracted script block =====

/* ===== v4.3 Communication Update ===== */
(function(){
  const STATUS = {
    online:{emoji:'🟢',label:'Online'},
    away:{emoji:'🟡',label:'Away'},
    busy:{emoji:'🔴',label:'Busy'},
    dnd:{emoji:'🌙',label:'Do Not Disturb'},
    invisible:{emoji:'⚫',label:'Invisible'},
    offline:{emoji:'⚪',label:'Offline'}
  };
  function esc(v){
    if(typeof escapeHTML==='function') return escapeHTML(v);
    return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function renderText(v){
    if(typeof renderChatText==='function') return renderChatText(v);
    return esc(v);
  }
  function me(){
    try{ if(typeof getDisplayName==='function') return getDisplayName(); }catch(e){}
    try{ if(typeof currentUser!=='undefined' && currentUser) return currentUser; }catch(e){}
    return localStorage.getItem('currentPokemonUser') || 'Guest';
  }
  function statusKeyFor(username){ return 'npqStatus_'+String(username||'Guest').toLowerCase(); }
  function getManualStatus(username){ return localStorage.getItem(statusKeyFor(username||me())) || 'online'; }
  function statusInfo(status){ return STATUS[status] || STATUS.online; }
  function timeText(value){ try{return value?new Date(value).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'';}catch(e){return '';} }
  function js(v){ return String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }

  window.v43GetMyStatus = function(){ return getManualStatus(me()); };
  window.v43StatusText = function(status){ const s=statusInfo(status); return `${s.emoji} ${s.label}`; };
  window.v43SetStatus = async function(status){
    const user=me();
    if(user==='Guest'){
      if(window.v42Toast) window.v42Toast('Login needed','Create or login to an account before setting status.','error');
      return;
    }
    if(!STATUS[status]) status='online';
    localStorage.setItem(statusKeyFor(user), status);
    try{ if(typeof myProfile!=='undefined' && myProfile) myProfile.status=status; }catch(e){}
    try{
      const database=(typeof db!=='undefined')?db:window.db;
      if(database) await database.from('profiles').update({status:status}).eq('username',user);
    }catch(e){ /* database may not have a status column yet; local status still works */ }
    if(typeof updateProfilePage==='function') updateProfilePage();
    if(typeof v2LoadFriendsIntoPanel==='function') setTimeout(()=>v2LoadFriendsIntoPanel('friends'),80);
    if(window.v42Toast) window.v42Toast('Status updated', window.v43StatusText(status),'success');
  };

  function ensureStatusUI(){
    const nameBox=document.querySelector('#v30ProfilePage .v30ProfileName');
    if(!nameBox) return;
    if(!document.getElementById('v43ProfileStatusPill')){
      nameBox.insertAdjacentHTML('beforeend',`<div class="v43StatusPill" id="v43ProfileStatusPill">🟢 Online</div>
      <select class="v43StatusSelect" id="v43StatusSelect" onchange="v43SetStatus(this.value)">
        <option value="online">🟢 Online</option>
        <option value="away">🟡 Away</option>
        <option value="busy">🔴 Busy</option>
        <option value="dnd">🌙 Do Not Disturb</option>
        <option value="invisible">⚫ Invisible</option>
      </select>`);
    }
  }

  const oldUpdateProfile = window.updateProfilePage;
  window.updateProfilePage = function(){
    if(typeof oldUpdateProfile==='function') oldUpdateProfile.apply(this,arguments);
    ensureStatusUI();
    const user=me();
    const status = user==='Guest' ? 'offline' : getManualStatus(user);
    const info=statusInfo(status);
    const pill=document.getElementById('v43ProfileStatusPill');
    const sel=document.getElementById('v43StatusSelect');
    if(pill) pill.textContent = `${info.emoji} ${info.label}`;
    if(sel) sel.value = status === 'offline' ? 'online' : status;
  };
  try{ updateProfilePage = window.updateProfilePage; }catch(e){}

  function getFriendPresence(name){
    const manual = null; // other users need DB status column later; fallback to current online cache
    if(manual && STATUS[manual]) return manual;
    try{ if(typeof isUserOnline==='function' && isUserOnline(name)) return 'online'; }catch(e){}
    return 'offline';
  }

  // Patch Friends/Chats sidebar rows to show Teams-like status labels.
  const oldLoadFriendsPanel = window.v2LoadFriendsIntoPanel;
  if(typeof oldLoadFriendsPanel==='function'){
    window.v2LoadFriendsIntoPanel = async function(mode){
      await oldLoadFriendsPanel.apply(this,arguments);
      try{
        document.querySelectorAll('.v29FriendRow').forEach(btn=>{
          const b=btn.querySelector('.v29FriendMeta b');
          if(!b) return;
          const name=b.textContent.trim();
          const st=getFriendPresence(name);
          const info=statusInfo(st);
          const meta=btn.querySelector('.v29FriendMeta');
          const old=meta.querySelector('.v43SmallStatus');
          if(old) old.remove();
          meta.insertAdjacentHTML('beforeend',`<span class="v43SmallStatus"><span class="v43StatusDot">${info.emoji}</span>${esc(info.label)}</span>`);
        });
      }catch(e){}
    };
    try{ v2LoadFriendsIntoPanel = window.v2LoadFriendsIntoPanel; }catch(e){}
  }

  function tickHTML(mine,isRead){
    if(!mine) return '';
    return `<span class="v43Ticks ${isRead?'read':''}" title="${isRead?'Read':'Delivered'}">✓✓</span>`;
  }

  function bubbleHTML(sender,text,createdAt,deleted,isSystem,messageId,isGroup,isRead){
    const mine = sender === me();
    const t = timeText(createdAt);
    if(isSystem){ return `<div class="v42System">${renderText(text)} ${t?`<span class="v42Time">${t}</span>`:''}</div>`; }
    if(deleted){ return `<div class="v42System">${esc(sender || 'Someone')} deleted this message ${t?`<span class="v42Time">${t}</span>`:''}</div>`; }
    const deleteBtn = mine && messageId ? `<button class="deleteMsgBtn" onclick="${isGroup?'deleteGroupMessage':'deletePrivateMessage'}('${String(messageId).replace(/'/g,"\\'")}')">Delete</button>` : '';
    const timeLine = t ? `<span class="v42Time">${t}${tickHTML(mine, !!isRead)}</span>` : `<span class="v42Time">${tickHTML(mine, !!isRead)}</span>`;
    return `<div class="v42BubbleWrap ${mine?'mine':'other'}"><div class="v42Bubble"><span class="v42Sender">${mine?'You':esc(sender)}</span>${renderText(text)}${timeLine}${deleteBtn}</div></div>`;
  }

  // Override private chat to include double-tick read receipts.
  const oldPrivate = window.loadPrivateChat;
  window.loadPrivateChat = async function(){
    try{
      if(typeof activeChatFriend==='undefined' || activeChatFriend===''){
        document.getElementById('chatMessages').innerHTML='<div class="v42System">Open a friend chat from the Friends sidebar.</div>'; return;
      }
      let ok=true;
      if(typeof getCurrentAccount==='function' && !getCurrentAccount()) ok=false;
      if(typeof isFriendWith==='function' && !(await isFriendWith(activeChatFriend))) ok=false;
      if(!ok){ document.getElementById('chatMessages').innerHTML='<div class="v42System">Open a friend chat from the Friends page.</div>'; return; }
      const database=(typeof db!=='undefined')?db:window.db;
      const key=(typeof getChatKey==='function')?getChatKey(me(),activeChatFriend):[me(),activeChatFriend].sort().join('_');
      let result=await database.from('private_messages').select('id, from_username, text, created_at, deleted, is_read').eq('chat_key',key).order('created_at',{ascending:true});
      let messages=result.data, error=result.error;
      const box=document.getElementById('chatMessages');
      if(error || !messages || messages.length===0){ box.innerHTML='<div class="v42System">No messages yet. Say hi!</div>'; return; }
      box.innerHTML=messages.map(m=>bubbleHTML(m.from_username,m.text,m.created_at,m.deleted,false,m.id,false,m.is_read)).join('');
      box.scrollTop=box.scrollHeight;
      if(typeof markPrivateChatRead==='function') markPrivateChatRead();
      const title=document.getElementById('chatFriendName');
      if(title && activeChatFriend){
        const st=getFriendPresence(activeChatFriend); const info=statusInfo(st);
        title.innerHTML = `${esc(activeChatFriend)}<span class="v43ChatHeaderStatus">${info.emoji} ${esc(info.label)}</span>`;
      }
    }catch(e){
      if(typeof oldPrivate==='function') return oldPrivate.apply(this,arguments);
    }
  };
  try{ loadPrivateChat = window.loadPrivateChat; }catch(e){}

  // Update status when logging in/opening profile.
  ['loginAccount','logoutAccount'].forEach(fn=>{
    const old=window[fn];
    if(typeof old==='function'){
      window[fn]=async function(){ const res=await old.apply(this,arguments); if(typeof updateProfilePage==='function') updateProfilePage(); return res; };
      try{ eval(fn+' = window[fn]'); }catch(e){}
    }
  });

  setTimeout(()=>{
    if(typeof updateProfilePage==='function') updateProfilePage();
    if(window.v42Toast) window.v42Toast('v4.3 ready','Status + WhatsApp ticks loaded.','success');
  },650);
})();

// ===== Next extracted script block =====

/* ===== v4.4 Communication & Storage Update =====
   Adds synced profile status + forced disappearing messages.
   For full online sync, Supabase should have optional columns:
   profiles.status text default 'online', private_messages.expires_at timestamptz, group_messages.expires_at timestamptz
*/
(function(){
  const STATUS={
    online:{emoji:'🟢',label:'Online'},away:{emoji:'🟡',label:'Away'},busy:{emoji:'🔴',label:'Busy'},
    dnd:{emoji:'🌙',label:'Do Not Disturb'},invisible:{emoji:'⚫',label:'Invisible'},offline:{emoji:'⚪',label:'Offline'}
  };
const allowedRetention=[ 1, 3, 30 ];
  function database(){ try{return (typeof db!=='undefined')?db:window.db;}catch(e){return window.db;} }
  function esc(v){ if(typeof escapeHTML==='function') return escapeHTML(v); return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function renderText(v){ if(typeof renderChatText==='function') return renderChatText(v); return esc(v); }
  function me(){ try{ if(typeof getDisplayName==='function') return getDisplayName(); }catch(e){} try{ if(typeof currentUser!=='undefined'&&currentUser) return currentUser; }catch(e){} return localStorage.getItem('currentPokemonUser')||'Guest'; }
  function timeText(value){ try{return value?new Date(value).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'';}catch(e){return '';} }
  function stInfo(s){ return STATUS[s]||STATUS.online; }
  function keyForPrivate(){ try{return getChatKey(me(),activeChatFriend);}catch(e){return [me(),activeChatFriend].sort().join('_');} }
  function retentionKeyPrivate(friend){ return 'npqRetention_private_'+[me(),friend].sort().join('_').toLowerCase(); }
  function retentionKeyGroup(id){ return 'npqRetention_group_'+String(id||'').toLowerCase(); }
  function getRetentionDays(mode,id){
    const key=mode==='group'?retentionKeyGroup(id):retentionKeyPrivate(id);
    let d=Number(localStorage.getItem(key)||30);
    if(!allowedRetention.includes(d)) d=30;
    return d;
  }
  function setRetentionDays(mode,id,days){
    days=Number(days); if(!allowedRetention.includes(days)) days=30;
    const key=mode==='group'?retentionKeyGroup(id):retentionKeyPrivate(id);
    localStorage.setItem(key,String(days));
    if(window.v42Toast) window.v42Toast('Disappearing messages',`Messages now disappear after ${days} days.`,'success');
    if(mode==='group' && typeof loadGroupChat==='function') setTimeout(loadGroupChat,80);
    if(mode==='private' && typeof loadPrivateChat==='function') setTimeout(loadPrivateChat,80);
  }
  window.v44SetRetention=function(mode,id,days){ setRetentionDays(mode,id,days); };
  function expiresIn(days){ return new Date(Date.now() + Number(days || 90) * 86400000).toISOString(); }
  function notExpired(m){ return !m.expires_at || new Date(m.expires_at).getTime()>Date.now(); }
  async function cleanupExpired(table,filter){
    const d=database(); if(!d) return;
    try{
      let q=d.from(table).delete().lt('expires_at',new Date().toISOString());
      Object.entries(filter||{}).forEach(([k,v])=>{ q=q.eq(k,v); });
      await q;
    }catch(e){}
  }
  function noticeHTML(mode,id){
    const days=getRetentionDays(mode,id);
return `<div class="v44ChatNotice"><span>🕒 Messages in this chat disappear after <b>${days} days</b>.</span><select class="v44RetentionSelect" onchange="v44SetRetention('${mode}','${esc(String(id)).replace(/'/g,'')}',this.value)"><option value="1" ${days===1?'selected':''}>1 day</option><option value="3" ${days===3?'selected':''}>3 days</option><option value="30" ${days===30?'selected':''}>30 days</option></select></div>`;
  }
  function ticks(mine,isRead){ if(!mine) return ''; return `<span class="v43Ticks ${isRead?'read':''}" title="${isRead?'Read':'Delivered'}">✓✓</span>`; }
  function bubbleHTML(sender,text,createdAt,deleted,isSystem,messageId,isGroup,isRead,expiresAt){
    const mine=sender===me(); const t=timeText(createdAt);
    if(isSystem) return `<div class="v42System">${renderText(text)} ${t?`<span class="v42Time">${t}</span>`:''}</div>`;
    if(deleted) return `<div class="v42System">${esc(sender||'Someone')} deleted this message ${t?`<span class="v42Time">${t}</span>`:''}</div>`;
    const deleteBtn=mine&&messageId?`<button class="deleteMsgBtn" onclick="${isGroup?'deleteGroupMessage':'deletePrivateMessage'}('${String(messageId).replace(/'/g,"\\'")}')">Delete</button>`:'';
    let expireLine='';
    if(expiresAt){ try{ expireLine=`<div class="v44ExpiredInfo">Expires ${new Date(expiresAt).toLocaleDateString()}</div>`;}catch(e){} }
        return `<div class="v42BubbleWrap ${mine?'mine':'other'}" data-expires="${expiresAt || ''}"><div class="v42Bubble"><span class="v42Sender">${mine?'You':esc(sender)}</span>${renderText(text)}<span class="v42Time">${t}${ticks(mine,!!isRead)}</span>${expireLine}${deleteBtn}</div></div>`;
  }

  setInterval(async () => {
    const nowMs = Date.now();
    document.querySelectorAll('.v42BubbleWrap[data-expires]').forEach((el) => {
      const exp = el.getAttribute('data-expires');
      if (exp && new Date(exp).getTime() <= nowMs) el.remove();
    });
    const d = database();
    if (d) {
      try {
        const iso = new Date(nowMs).toISOString();
        await d.from('private_messages').delete().lt('expires_at', iso);
        await d.from('group_messages').delete().lt('expires_at', iso);
      } catch (e) {}
    }
  }, 2000);

  // Save status to Supabase and refresh friends from Supabase.
  const previousSetStatus=window.v43SetStatus;
  window.v43SetStatus=async function(status){
    const user=me();
    if(user==='Guest'){ if(window.v42Toast) window.v42Toast('Login needed','Login before setting status.','error'); return; }
    if(!STATUS[status]) status='online';
    try{ localStorage.setItem('npqStatus_'+user.toLowerCase(),status); }catch(e){}
    try{ if(typeof myProfile!=='undefined'&&myProfile) myProfile.status=status; }catch(e){}
    const d=database();
    try{ if(d) await d.from('profiles').update({status:status,last_active:new Date().toISOString()}).eq('username',user); }catch(e){}
    if(typeof updateProfilePage==='function') updateProfilePage();
    if(typeof v2LoadFriendsIntoPanel==='function') setTimeout(()=>v2LoadFriendsIntoPanel('friends'),120);
    if(window.v42Toast) window.v42Toast('Status updated',`${stInfo(status).emoji} ${stInfo(status).label}`,'success');
  };

   async function syncedStatuses(names){
    const out={}; const d=database();
    if(!d||!names||!names.length) return out;
    try{
      const {data,error}=await d.from('profiles').select('username,last_active').in('username',names);
      if(!error && data){
        data.forEach(p=>{
          const isRecent = p.last_active && (Date.now()-new Date(p.last_active).getTime()<30000);
          out[p.username] = isRecent ? 'online' : 'offline';
        });
      }
    }catch(e){}
    return out;
  }

  const oldFriendsPanel=window.v2LoadFriendsIntoPanel;
  if(typeof oldFriendsPanel==='function'){
    window.v2LoadFriendsIntoPanel=async function(mode){
      await oldFriendsPanel.apply(this,arguments);
      try{
        const d=database();
        let bannedSet=new Set();
        if(d){
          const {data:bannedRows}=await d.from('profiles').select('username').eq('is_banned',true);
          bannedSet=new Set((bannedRows||[]).map(r=>String(r.username||'').toLowerCase()));
        }
        const rows=[...document.querySelectorAll('.v29FriendRow')];
        rows.forEach(row=>{
          const b=row.querySelector('.v29FriendMeta b');
          const name=b?b.textContent.trim().toLowerCase():'';
          if(name && bannedSet.has(name)) row.remove();
        });
        const remainingRows=[...document.querySelectorAll('.v29FriendRow')];
        const names=remainingRows.map(r=>{const b=r.querySelector('.v29FriendMeta b'); return b?b.textContent.trim():'';}).filter(Boolean);
        const map=await syncedStatuses(names);
        remainingRows.forEach(row=>{
          const b=row.querySelector('.v29FriendMeta b'); if(!b) return;
          const name=b.textContent.trim(); const info=stInfo(map[name]||'offline');
          const meta=row.querySelector('.v29FriendMeta');
          row.querySelectorAll('.v43SmallStatus,.v44SyncedStatus').forEach(x=>x.remove());
          meta.insertAdjacentHTML('beforeend',`<span class="v44SyncedStatus">${info.emoji} ${esc(info.label)}</span>`);
          const dot=row.querySelector('.v29Dot'); if(dot) dot.textContent=info.emoji;
        });
      }catch(e){}
    };
    try{ v2LoadFriendsIntoPanel=window.v2LoadFriendsIntoPanel; }catch(e){}
  }

  // Private chat loader with cleanup + expiry notice + read ticks.
  window.loadPrivateChat=async function(){
    try{
      const box=document.getElementById('chatMessages');
      if(!box) return;
      if(typeof activeChatFriend==='undefined'||!activeChatFriend){ box.innerHTML='<div class="v42System">Open a friend chat from the Friends sidebar.</div>'; return; }
      let ok=true; if(typeof getCurrentAccount==='function'&&!getCurrentAccount()) ok=false; if(typeof isFriendWith==='function'&&!(await isFriendWith(activeChatFriend))) ok=false;
     if(!ok){
  activeChatFriend = '';
  localStorage.removeItem('activeChatFriend');
  const titleEl = document.getElementById('chatFriendName');
  if(titleEl) titleEl.innerText = 'No chat selected';
  box.innerHTML='<div class="v42System">Open a friend chat from the Friends page.</div>';
  return;
}
      const d=database(); const key=keyForPrivate();
      await cleanupExpired('private_messages',{chat_key:key});
      let fields='id, from_username, text, created_at, deleted, is_read, expires_at';
      let result=await d.from('private_messages').select(fields).eq('chat_key',key).order('created_at',{ascending:true});
      if(result.error){ result=await d.from('private_messages').select('id, from_username, text, created_at, deleted, is_read').eq('chat_key',key).order('created_at',{ascending:true}); }
      let messages=(result.data||[]).filter(notExpired);
      const notice=noticeHTML('private',activeChatFriend);
      if(result.error||!messages.length){ box.innerHTML=notice+'<div class="v42System">No messages yet. Say hi!</div>'; return; }
      box.innerHTML=notice+messages.map(m=>bubbleHTML(m.from_username,m.text,m.created_at,m.deleted,false,m.id,false,m.is_read,m.expires_at)).join('');
      box.scrollTop=box.scrollHeight;
      if(typeof markPrivateChatRead==='function') await markPrivateChatRead();
      const title=document.getElementById('chatFriendName');
      if(title&&activeChatFriend){
        const map=await syncedStatuses([activeChatFriend]); const info=stInfo(map[activeChatFriend]||'offline');
        title.innerHTML=`${esc(activeChatFriend)}<span class="v43ChatHeaderStatus">${info.emoji} ${esc(info.label)}</span>`;
      }
    }catch(e){ console.warn('v4.4 private chat load fallback',e); }
  };
  try{ loadPrivateChat=window.loadPrivateChat; }catch(e){}

  // Group chat loader with cleanup + expiry notice.
  window.loadGroupChat=async function(){
    try{
      const box=document.getElementById('chatMessages'); if(!box) return;
      if(typeof activeGroupId==='undefined'||!activeGroupId){ box.innerHTML='<div class="v42System">Open a group from the Groups sidebar.</div>'; return; }
      const d=database();
      await cleanupExpired('group_messages',{group_id:activeGroupId});
      let result=await d.from('group_messages').select('id, from_username, text, created_at, deleted, is_system, expires_at, read_by').eq('group_id',activeGroupId).order('created_at',{ascending:true});
      if(result.error){ result=await d.from('group_messages').select('id, from_username, text, created_at, deleted, is_system, read_by').eq('group_id',activeGroupId).order('created_at',{ascending:true}); }
      let messages=(result.data||[]).filter(notExpired);
      const notice=noticeHTML('group',activeGroupId);
      if(result.error||!messages.length){ box.innerHTML=notice+'<div class="v42System">No messages yet. Say hi!</div>'; return; }
      box.innerHTML=notice+messages.map(m=>bubbleHTML(m.from_username||'System',m.text,m.created_at,m.deleted,m.is_system,m.id,true,Array.isArray(m.read_by)&&m.read_by.length>1,m.expires_at)).join('');
      box.scrollTop=box.scrollHeight;
      if(typeof markGroupChatRead==='function') await markGroupChatRead();
    }catch(e){ console.warn('v4.4 group chat load fallback',e); }
  };
  try{ loadGroupChat=window.loadGroupChat; }catch(e){}

  // Sending overrides: add expires_at. If DB column missing, gracefully fall back so app still works during testing.
    // Anti-spam system: deletes spam burst -> 24h mute + warning -> permanent ban on repeat
  const v44MsgBurst = [];
  async function v44EnforceAntiSpam(text) {
    const user = me();
    if (!user || user === 'Guest') return false;
    const d = database();
    if (!d) return true;

    try {
      const { data: prof } = await d
        .from('profiles')
        .select('muted_until, spam_warnings, is_banned')
        .eq('username', user)
        .maybeSingle();

      if (prof && prof.is_banned && String(user).toLowerCase() !== 'nags1479') {
        alert('Your account has been permanently banned for repeated spamming.');
        if (typeof logoutAccount === 'function') await logoutAccount();
        return false;
      }

      if (prof && prof.muted_until) {
        const muteEnd = new Date(prof.muted_until).getTime();
        if (muteEnd > Date.now()) {
          const minsLeft = Math.ceil((muteEnd - Date.now()) / 60000);
          const hrs = Math.floor(minsLeft / 60);
          const mins = minsLeft % 60;
          const timeStr = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
          const msg = `You are muted in all chats for ${timeStr} due to spamming.`;
          if (window.v42Toast) window.v42Toast('Muted (24h)', msg, 'error');
          else alert(msg);
          return false;
        }
      }

      const now = Date.now();
      const clean = String(text || '').trim().toLowerCase();
      v44MsgBurst.push({ t: now, text: clean });
      while (v44MsgBurst.length && now - v44MsgBurst[0].t > 10000) v44MsgBurst.shift();

      const sameCount = v44MsgBurst.filter(m => m.text === clean).length;
      const isSpamming = v44MsgBurst.length >= 6 || sameCount >= 4;

      if (isSpamming && String(user).toLowerCase() !== 'nags1479') {
        v44MsgBurst.length = 0;
        const cutoff = new Date(now - 15000).toISOString();

        // 1. Delete the spam burst from both private and group chats
        await d.from('private_messages').delete().eq('from_username', user).gte('created_at', cutoff);
        await d.from('group_messages').delete().eq('from_username', user).gte('created_at', cutoff);

        const warnings = Number((prof && prof.spam_warnings) || 0);
        if (warnings >= 1) {
          // Strike 2: Permanent ban
          await d.from('profiles').update({ is_banned: true, spam_warnings: warnings + 1 }).eq('username', user);
          alert('ACCOUNT BANNED: You continued spamming after your 24-hour mute warning.');
          if (typeof logoutAccount === 'function') await logoutAccount();
        } else {
          // Strike 1: 24-hour mute + official warning
          const muteUntil = new Date(now + 24 * 60 * 60 * 1000).toISOString();
          await d.from('profiles').update({ muted_until: muteUntil, spam_warnings: 1 }).eq('username', user);
          if (typeof loadPrivateChat === 'function' && activeChatFriend) await loadPrivateChat();
          if (typeof loadGroupChat === 'function' && activeGroupId) await loadGroupChat();
          alert('WARNING (1/2): Your spam messages were deleted and you are muted for 24 hours across all chats. If you spam again after your mute ends, your account will be permanently banned.');
        }
        return false;
      }
    } catch (e) {
      console.warn('Anti-spam check note:', e);
    }
    return true;
  }

  // Sending overrides: anti-spam + expires_at
  const oldSendPrivate=window.sendPrivateChat;
  window.sendPrivateChat=async function(){
    try{
      if(me()==='Guest'){ alert('Login first.'); return; }
      if(!activeChatFriend){ alert('Open a friend chat first.'); return; }
      if(typeof isFriendWith==='function'&&!(await isFriendWith(activeChatFriend))){ alert('You can only chat with friends.'); return; }
      const input=document.getElementById('chatInput'); let text=(input&&input.value?input.value:'').trim(); if(!text) return;
      if(!(await v44EnforceAntiSpam(text))) return;
      if(typeof validateChatText==='function'){ const err=validateChatText(text); if(err){ alert(err); return; } }
      if(typeof censorMessage==='function') text=censorMessage(text);
      const days=getRetentionDays('private',activeChatFriend); const d=database(); const key=keyForPrivate();
      let payload={chat_key:key,from_username:me(),to_username:activeChatFriend,text:text,is_read:false,expires_at:expiresIn(days)};
      let {error}=await d.from('private_messages').insert(payload);
      if(error){ delete payload.expires_at; ({error}=await d.from('private_messages').insert(payload)); }
      if(error){ alert('Error sending message: '+error.message); return; }
      if(typeof createNotification==='function') await createNotification(activeChatFriend,me()+' sent you a message.','chat');
      if(input) input.value='';
      await loadPrivateChat();
      if(typeof updateNotificationBadges==='function') await updateNotificationBadges();
    }catch(e){ if(typeof oldSendPrivate==='function') return oldSendPrivate.apply(this,arguments); }
  };
  try{ sendPrivateChat=window.sendPrivateChat; }catch(e){}

  const oldSendGroup=window.sendGroupChat;
  window.sendGroupChat=async function(){
    try{
      if(me()==='Guest'){ alert('Login first.'); return; }
      if(!activeGroupId){ alert('Open a group first.'); return; }
      const input=document.getElementById('chatInput'); let text=(input&&input.value?input.value:'').trim(); if(!text) return;
      if(!(await v44EnforceAntiSpam(text))) return;
      if(typeof validateChatText==='function'){ const err=validateChatText(text); if(err){ alert(err); return; } }
      if(typeof censorMessage==='function') text=censorMessage(text);
      const days=getRetentionDays('group',activeGroupId); const d=database();
      let payload={group_id:activeGroupId,from_username:me(),text:text,is_system:false,read_by:[me()],expires_at:expiresIn(days)};
      let {error}=await d.from('group_messages').insert(payload);
      if(error){ delete payload.expires_at; ({error}=await d.from('group_messages').insert(payload)); }
      if(error){ alert('Error sending group message: '+error.message); return; }
      if(input) input.value='';
      await loadGroupChat();
      if(typeof updateNotificationBadges==='function') await updateNotificationBadges();
    }catch(e){ if(typeof oldSendGroup==='function') return oldSendGroup.apply(this,arguments); }
  };
  try{ sendGroupChat=window.sendGroupChat; }catch(e){}

  // Small admin-only SQL helper card, hidden from normal players by permission page anyway.
  setTimeout(()=>{
    const admin=document.getElementById('v2AdminPage')||document.getElementById('adminPage');
    if(admin&&!document.getElementById('v44SqlCard')){
      admin.insertAdjacentHTML('beforeend',`<div id="v44SqlCard" class="v2FeatureCard" style="text-align:left;margin-top:12px"><b>Owner setup note</b><br><small>For full status/disappearing-message sync, add optional columns in Supabase:</small><pre style="white-space:pre-wrap;font-size:11px;background:rgba(0,0,0,.25);padding:10px;border-radius:12px;overflow:auto">alter table profiles add column if not exists status text default 'online';
alter table private_messages add column if not exists expires_at timestamptz;
alter table group_messages add column if not exists expires_at timestamptz;
create index if not exists private_messages_expires_at_idx on private_messages(expires_at);
create index if not exists group_messages_expires_at_idx on group_messages(expires_at);</pre></div>`);
    }
  },1200);

  setTimeout(()=>{ if(window.v42Toast) window.v42Toast('Communication storage ready','Status sync + disappearing messages loaded.','success'); },700);
})();
// ===== Live Owner & Admin Dashboard Controller =====
async function loadAdminDashboard() {
    const adminPage = document.getElementById("v2AdminPage");
    if (!adminPage) return;

    const myRole = getAccountRole();
    if (myRole !== "Owner" && myRole !== "Admin") return;

    adminPage.innerHTML = `
        <h2>Admin Dashboard 🛠</h2>
        <p>Signed in as <b>${escapeHTML(currentUser)}</b> (<span class="v2RolePill">${escapeHTML(myRole)}</span>)</p>
        <div id="adminStatusMsg" class="smallText" style="margin:8px 0;font-weight:bold;">Loading players...</div>
        <div class="settingBox" style="text-align:left;overflow-x:auto;">
            <h3>Registered Players</h3>
            <div id="adminUsersTable">Loading...</div>
        </div>
    `;

    try {
        const res = await fetch("/api/auth/admin/users");
        const data = await res.json();

        if (!res.ok || !data.success) {
            document.getElementById("adminStatusMsg").innerText = data.message || "Access denied.";
            return;
        }

        const users = data.users || [];
        document.getElementById("adminStatusMsg").innerText = `Total Accounts: ${users.length}`;

        document.getElementById("adminUsersTable").innerHTML = users.map(u => {
            const isOwner = u.role === "Owner";
            const isAdmin = u.role === "Admin";
            let actionButtons = "";

            if (!isOwner) {
                if (myRole === "Owner") {
                    actionButtons += isAdmin
                        ? `<button onclick="adminChangeRole('${escapeHTML(u.username)}', 'Player')">Demote to Player</button> `
                        : `<button class="goodBtn" onclick="adminChangeRole('${escapeHTML(u.username)}', 'Admin')">Make Admin</button> `;
                        actionButtons += `<button onclick="adminResetPassword('${escapeHTML(u.username)}')">Reset Password</button> `;
                }
                if (myRole === "Owner" || (!isAdmin && myRole === "Admin")) {
                    actionButtons += `<button class="dangerBtn" onclick="adminDeleteUser('${escapeHTML(u.username)}')">Remove</button>`;
                }
            } else {
                actionButtons = `<span class="smallText">Protected Owner</span>`;
            }

            return `
                <div class="friendRow" style="margin-bottom:8px;">
                    <div>
                        <b>${escapeHTML(u.username)}</b> <span class="titleBadge">${escapeHTML(u.role)}</span>
                        <div class="lastSeen">Age: ${u.age} (${escapeHTML(u.age_group)}) • Level ${u.level || 1} • Score: ${u.score || 0} • Coins: ${u.coins || 0}</div>
                    </div>
                    <div>${actionButtons}</div>
                </div>
            `;
        }).join("");
    } catch (err) {
        console.error("Admin dashboard load error:", err);
        document.getElementById("adminStatusMsg").innerText = "Error loading users from server.";
    }
}

async function adminChangeRole(username, newRole) {
    if (!confirm(`Change ${username}'s role to ${newRole}?`)) return;
    try {
        const res = await fetch("/api/auth/admin/role", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, role: newRole })
        });
        const data = await res.json();
        alert(data.message || "Role updated.");
        loadAdminDashboard();
    } catch (err) {
        alert("Server error updating role.");
    }
}

async function adminDeleteUser(username) {
    if (!confirm(`Permanently delete user ${username}?`)) return;
    try {
        const res = await fetch(`/api/auth/admin/users/${encodeURIComponent(username)}`, {
            method: "DELETE"
        });
        const data = await res.json();
        alert(data.message || "User removed.");
        loadAdminDashboard();
    } catch (err) {
        alert("Server error removing user.");
    }
}

async function adminResetPassword(username) {
    const newPassword = prompt(`Enter a new password for ${username} (at least 8 characters):`);
    if (!newPassword) return;
    try {
        const res = await fetch("/api/auth/admin/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, newPassword })
        });
        const data = await res.json();
        alert(data.message || "Password reset.");
    } catch (err) {
        alert("Server error resetting password.");
    }
}
window.adminResetPassword = adminResetPassword;

window.loadAdminDashboard = loadAdminDashboard;
window.adminChangeRole = adminChangeRole;
window.adminDeleteUser = adminDeleteUser;

// Hook into v2Go so clicking Admin automatically loads the live player list
const _prevV2GoAdminHook = window.v2Go;
window.v2Go = async function(section) {
    if (_prevV2GoAdminHook) await _prevV2GoAdminHook(section);
    if (section === "admin") {
        await loadAdminDashboard();
    }
};

async function initAltchaWidget() {
    const w = document.getElementById("signupAltcha");
    if (!w) return;
    try {
        const res = await fetch("/api/auth/altcha-challenge");
        const data = await res.json();
        if (typeof w.configure === "function") {
            w.configure({ challenge: data });
        }
    } catch (e) {}
}
setTimeout(initAltchaWidget, 300);

// ===== Server-Verified Quiz, Daily Rewards & Shop (Fixes Audit #7) =====
window.loadPokemon = async function() {
    answered = false;
    nextBtn.disabled = true;
    document.getElementById("pokeball").style.display = "none";
    document.getElementById("answers").innerHTML = "";
    document.getElementById("hint").innerText = "";
    document.getElementById("pokemonImage").style.display = "none";
    document.getElementById("silhouette").style.display = "block";
    clearSilhouetteImage();

    try {
        const res = await fetch("/api/game/question", { credentials: "include" });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Failed to load");

        currentSprite = await preloadImage(data.sprite).catch(() => data.sprite);
        setSilhouetteImage(currentSprite);

        const imageEl = document.getElementById("pokemonImage");
        imageEl.src = currentSprite;
        imageEl.style.display = "none";

        document.getElementById("answers").innerHTML = data.options.map(name =>
            `<button onclick="checkAnswer('${name.replace(/'/g, "\\'")}')">${escapeHTML(name)}</button>`
        ).join("");

        document.getElementById("bar").style.width = Math.min(score * 5, 100) + "%";
    } catch (error) {
        document.getElementById("hint").innerText = "Pokémon failed to load. Check internet and click Next.";
        nextBtn.disabled = false;
    }
};
loadPokemon = window.loadPokemon;

window.checkAnswer = async function(choice) {
    if (answered) return;
    answered = true;

    const buttons = document.querySelectorAll("#answers button");
    buttons.forEach(btn => btn.disabled = true);

    try {
        const res = await fetch("/api/game/answer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ choice })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message);

        correctName = data.correctName;
        currentPokemonId = data.pokemonId;
        currentIsShiny = data.isShiny;

        buttons.forEach(btn => {
            if (btn.innerText.toLowerCase() === correctName.toLowerCase()) btn.style.background = "#2ecc71";
            else if (btn.innerText.toLowerCase() === choice.toLowerCase()) btn.style.background = "#e74c3c";
        });

        document.getElementById("silhouette").style.display = "none";
        document.getElementById("pokemonImage").style.display = "block";

        if (data.correct) {
            if (data.stats) {
                score = data.stats.score;
                xp = data.stats.xp;
                level = data.stats.level;
                collection = data.stats.collection;
                if (myProfile) {
                    myProfile.score = score;
                    myProfile.xp = xp;
                    myProfile.level = level;
                    myProfile.collection = collection;
                }
                updateLeaderboard();
                syncProfileToSupabase(myProfile);
            } else {
                // Guest mode
                score++;
                xp += 10;
                if (xp >= 100) { level++; xp = 0; }
                collection.push({
                    name: correctName, id: currentPokemonId, image: currentSprite,
                    shiny: currentIsShiny, rarity: data.rarity
                });
                saveGameData();
            }

            if (myProfile && myProfile.stats && db) {
                myProfile.stats.correct = (myProfile.stats.correct || 0) + 1;
                await db.from("profiles").update({ stats: myProfile.stats }).eq("username", currentUser);
            }

            document.getElementById("hint").innerHTML = currentIsShiny
                ? `<span class="shinyAlert">Correct! ✨ SHINY ${escapeHTML(correctName)}! Rarity: ${data.rarity}</span>`
                : `Correct! It was ${escapeHTML(correctName)}. Rarity: ${data.rarity}`;
        } else {
            document.getElementById("hint").innerText = "Wrong! It was " + correctName + ".";
        }

        scoreEl.innerText = score;
        levelEl.innerText = level;
        xpfillEl.style.width = xp + "%";
        updateCollection();
        checkAchievements();
    } catch (e) {
        document.getElementById("hint").innerText = "Error checking answer.";
    }
    nextBtn.disabled = false;
};
checkAnswer = window.checkAnswer;

window.claimDailyReward = async function() {
    if (currentUser === "Guest") {
        document.getElementById("dailyMsg").innerText = "Login first to claim daily rewards.";
        return;
    }
    try {
        const res = await fetch("/api/game/daily", { method: "POST", credentials: "include" });
        const data = await res.json();
        if (!res.ok || !data.success) {
            document.getElementById("dailyMsg").innerText = data.message || "Could not claim reward.";
            return;
        }
        coins = data.coins;
        xp = data.xp;
        level = data.level;
        dailyStreak = data.daily_streak;
        lastDailyClaim = data.last_daily_claim;
        if (myProfile) {
            myProfile.coins = coins;
            myProfile.xp = xp;
            myProfile.level = level;
            myProfile.daily_streak = dailyStreak;
            myProfile.last_daily_claim = lastDailyClaim;
            syncProfileToSupabase(myProfile);
        }
        levelEl.innerText = level;
        xpfillEl.style.width = xp + "%";
        if (coinCountEl) coinCountEl.innerText = coins;
        if (streakCountEl) streakCountEl.innerText = dailyStreak;
        updateDailyRewardsPage();
        checkAchievements();
        document.getElementById("dailyMsg").innerText = data.message;
    } catch (e) {
        document.getElementById("dailyMsg").innerText = "Server error claiming daily reward.";
    }
};
claimDailyReward = window.claimDailyReward;

window.buyShopItem = async function(item) {
    if (currentUser === "Guest") {
        document.getElementById("shopMsg").innerText = "Login first to use the shop.";
        return;
    }
    try {
        const res = await fetch("/api/game/shop", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ item })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            document.getElementById("shopMsg").innerText = data.message || "Purchase failed.";
            return;
        }
        coins = data.coins;
        xp = data.xp;
        level = data.level;
        if (myProfile) {
            myProfile.coins = coins;
            myProfile.xp = xp;
            myProfile.level = level;
            syncProfileToSupabase(myProfile);
        }
        levelEl.innerText = level;
        xpfillEl.style.width = xp + "%";
        if (coinCountEl) coinCountEl.innerText = coins;
        updateShopPage();
        checkAchievements();
        document.getElementById("shopMsg").innerText = data.message;
    } catch (e) {
        document.getElementById("shopMsg").innerText = "Server error processing purchase.";
    }
};
buyShopItem = window.buyShopItem;



// ===== Instant Offline on Close/Logout + 10s Live Status Refresh =====
(function() {
  function markOfflineNow() {
    const me = localStorage.getItem("currentPokemonUser");
    if (!me || me === "Guest") return;
    const payload = JSON.stringify({
      table: "profiles",
      action: "update",
      payload: { status: "offline", last_active: "1970-01-01T00:00:00.000Z" },
      filters: [{ op: "eq", col: "username", val: me }]
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/db/query", new Blob([payload], { type: "application/json" }));
    } else {
      fetch("/api/db/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true }).catch(() => {});
    }
  }

  window.addEventListener("beforeunload", markOfflineNow);

  const origLogout = window.logoutAccount;
  if (typeof origLogout === "function") {
    window.logoutAccount = async function() {
      markOfflineNow();
      return origLogout.apply(this, arguments);
    };
    try { logoutAccount = window.logoutAccount; } catch (e) {}
  }

  setInterval(() => {
    const me = localStorage.getItem("currentPokemonUser");
    if (!me || me === "Guest") return;
    if (typeof updateFriendsPage === "function") updateFriendsPage();
    if (typeof v2LoadFriendsIntoPanel === "function") v2LoadFriendsIntoPanel("friends");
  }, 10000);
})();


// ===== Instant Socket.IO Presence Sync =====
(function() {
  function syncSocketUser() {
    const me = localStorage.getItem("currentPokemonUser");
    if (window.socket && me && me !== "Guest") {
      window.socket.emit("register_user", me);
    }
  }
  setInterval(syncSocketUser, 3000);
  setTimeout(() => {
    syncSocketUser();
    if (window.socket) {
      window.socket.on("presence_changed", () => {
        if (typeof updateFriendsPage === "function") updateFriendsPage();
        if (typeof v2LoadFriendsIntoPanel === "function") v2LoadFriendsIntoPanel("friends");
      });
    }
  }, 1000);
})();
