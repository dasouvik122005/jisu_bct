const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

const protect = async (req, res, next) => {
    if (!process.env.JWT_SECRET) {
        return res.status(500).json({ message: "Server authentication is not configured" });
    }

    const authorization = req.headers.authorization;
    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Not authorized, no token" });
    }

    const token = authorization.slice(7).trim();
    if (!token) {
        return res.status(401).json({ message: "Not authorized, no token" });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return res.status(401).json({ message: "Not authorized, token failed" });
    }

    if (!decoded || typeof decoded !== "object" || typeof decoded.userId !== "string") {
        return res.status(401).json({ message: "Not authorized, token failed" });
    }

    try {
        const user = await User.findById(decoded.userId).select("+passwordChangedAt");
        if (
            !user ||
            decoded.passwordVersion !== (user.passwordChangedAt?.getTime() || 0)
        ) {
            return res.status(401).json({ message: "Not authorized, token failed" });
        }
        req.userId = decoded.userId;
        return next();
    } catch (error) {
        console.error("Failed to validate authenticated user", {
            name: error?.name,
            code: error?.code,
        });
        return res.status(500).json({ message: "Authentication temporarily unavailable" });
    }
};

module.exports = { protect };