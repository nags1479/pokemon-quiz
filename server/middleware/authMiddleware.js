function requireAuth(req, res, next) {
    if (!req.session || !req.session.user) {
        return res.status(401).json({
            success: false,
            message: "Authentication required."
        });
    }
    next();
}

function requireAdmin(req, res, next) {
    if (!req.session || !req.session.user) {
        return res.status(401).json({
            success: false,
            message: "Authentication required."
        });
    }
    if (req.session.user.role !== "Admin" && req.session.user.role !== "Owner") {
        return res.status(403).json({
            success: false,
            message: "Admin privileges required."
        });
    }
    next();
}

function requireOwner(req, res, next) {
    if (!req.session || !req.session.user || req.session.user.role !== "Owner") {
        return res.status(403).json({
            success: false,
            message: "Owner privileges required."
        });
    }
    next();
}

module.exports = {
    requireAuth,
    requireAdmin,
    requireOwner
};
