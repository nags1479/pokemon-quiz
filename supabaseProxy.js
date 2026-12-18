const express = require("express");
const { createClient } = require("@supabase/supabase-js");

const router = express.Router();

const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ALLOWED_TABLES = [
    "profiles", "friendships", "friend_requests",
    "private_messages", "groups", "group_messages",
    "trade_requests", "notifications"
];

router.post("/query", async (req, res) => {
    if (!req.session || !req.session.user) {
        return res.json({ data: [], error: null });
    }

    const me = req.session.user.username;
    const isOwner = req.session.user.role === "Owner" || String(me).toLowerCase() === "nags1479";
    const isStaff = isOwner || req.session.user.role === "Admin";
    const { table, action, payload, options, filters } = req.body || {};

    if (!ALLOWED_TABLES.includes(table)) {
        return res.status(403).json({ data: null, error: { message: "Table not allowed." } });
    }

    try {
        if (action === "insert" || action === "upsert") {
            const rows = Array.isArray(payload) ? payload : [payload];
            for (const row of rows) {
                if (table === "private_messages" && row.from_username && row.from_username !== me) {
                    return res.status(403).json({ data: null, error: { message: "Cannot send as another user." } });
                }
                if (table === "group_messages" && !row.is_system && row.from_username && row.from_username !== me) {
                    return res.status(403).json({ data: null, error: { message: "Cannot send as another user." } });
                }
                if (table === "friend_requests" && row.from_username && row.from_username !== me) {
                    return res.status(403).json({ data: null, error: { message: "Cannot send request as another user." } });
                }
                if (table === "trade_requests" && row.from_username && row.from_username !== me) {
                    return res.status(403).json({ data: null, error: { message: "Cannot trade as another user." } });
                }
                if (table === "profiles" && !isStaff && row.username && String(row.username).toLowerCase() !== String(me).toLowerCase()) {
                    return res.status(403).json({ data: null, error: { message: "Cannot modify another profile." } });
                }
            }
        }

        let query = supabaseAdmin.from(table);

        if (action === "select") {
            query = query.select(options?.columns || "*", options?.selectOpts || {});
        } else if (action === "insert") {
            query = query.insert(payload);
            if (options?.selectAfter) query = query.select();
        } else if (action === "upsert") {
            query = query.upsert(payload, options?.upsertOpts || {});
        } else if (action === "update") {
            if (table === "profiles") {
                if (!isStaff) {
                    const touchesOther = !(filters || []).some(f => f.op === "eq" && f.col === "username" && String(f.val).toLowerCase() === String(me).toLowerCase());
                    if (touchesOther) return res.status(403).json({ data: null, error: { message: "Forbidden." } });
                } else if (!isOwner) {
                    if (payload && "is_protected" in payload) {
                        return res.status(403).json({ data: null, error: { message: "Only the Owner can give or remove protection." } });
                    }
                    const targetFilter = (filters || []).find(f => f.op === "eq" && f.col === "username");
                    if (targetFilter && String(targetFilter.val).toLowerCase() !== String(me).toLowerCase()) {
                        const { data: targetProf } = await supabaseAdmin
                            .from("profiles")
                            .select("role, is_protected")
                            .eq("username", targetFilter.val)
                            .maybeSingle();

                        if (targetProf && (targetProf.is_protected || ["Owner", "Admin"].includes(targetProf.role))) {
                            return res.status(403).json({ data: null, error: { message: "Admins cannot ban or modify other Admins or Protected users." } });
                        }
                    }
                }
            }
            query = query.update(payload);
        } else if (action === "delete") {
            query = query.delete();
        } else {
            return res.status(400).json({ data: null, error: { message: "Invalid action." } });
        }

        for (const f of (filters || [])) {
            if (f.op === "eq") query = query.eq(f.col, f.val);
            else if (f.op === "neq") query = query.neq(f.col, f.val);
            else if (f.op === "ilike") query = query.ilike(f.col, f.val);
            else if (f.op === "like") query = query.like(f.col, f.val);
            else if (f.op === "lt") query = query.lt(f.col, f.val);
            else if (f.op === "lte") query = query.lte(f.col, f.val);
            else if (f.op === "gt") query = query.gt(f.col, f.val);
            else if (f.op === "gte") query = query.gte(f.col, f.val);
            else if (f.op === "in") query = query.in(f.col, f.val);
            else if (f.op === "or") query = query.or(f.val);
            else if (f.op === "contains") query = query.contains(f.col, f.val);
            else if (f.op === "not") query = query.not(f.col, f.subOp, f.val);
            else if (f.op === "order") query = query.order(f.col, f.val);
            else if (f.op === "limit") query = query.limit(f.val);
        }

        if (options?.single) query = query.single();
        else if (options?.maybeSingle) query = query.maybeSingle();

        const result = await query;
        return res.json({ data: result.data, error: result.error, count: result.count });
    } catch (err) {
        return res.status(500).json({ data: null, error: { message: err.message } });
    }
});

module.exports = router;