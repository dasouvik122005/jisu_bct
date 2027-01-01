const User = require("../models/user.model");
const Task = require("../models/task.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

/**
 * Hash a raw reset token with SHA-256 so plaintext tokens are never stored in the DB.
 */
const hashResetToken = (token) =>
    crypto.createHash("sha256").update(token).digest("hex");

const isValidEmail = (email) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isValidPassword = (password) =>
    typeof password === "string" && password.length >= 8 && password.length <= 128;

/**
 * Send a password reset email when SMTP environment variables are configured.
 */
const sendResetEmail = async (toEmail, resetUrl) => {
    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === "true" || Number(process.env.SMTP_PORT) === 465,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: toEmail,
        subject: "Password Reset Request",
        text: `You requested a password reset. Open the link below to set a new password (valid for 15 minutes):\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
        html: `
            <p>You requested a password reset.</p>
            <p>Click the link below to set a new password (valid for 15 minutes):</p>
            <p><a href="${resetUrl}">${resetUrl}</a></p>
            <p>If you did not request this, you can safely ignore this email.</p>
        `,
    });
};

const register = async (req, res) => {
    try {
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            return res.status(400).json({ message: "Invalid registration payload" });
        }
        let { name, email, password } = req.body;
        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.trim().length > 100
        ) {
            return res.status(400).json({ message: "Please provide a valid name" });
        }
        if (typeof email !== "string" || !isValidEmail(email.trim())) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }
        if (!isValidPassword(password)) {
            return res.status(400).json({
                message: "Password must be between 8 and 128 characters",
            });
        }
        email = email.toLowerCase().trim();

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(400).json({
                message: "User already exists",
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const userData = {
            name: name.trim(),
            email,
            password: hashedPassword,
        };

        const user = new User(userData);

        await user.save();

        res.status(201).json({
            message: "User registered successfully",
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
            },
        });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ message: "User already exists" });
        }
        console.error("Registration failed", { name: error?.name, code: error?.code });
        return res.status(500).json({ message: "Server error" });
    }
};

const login = async (req, res) => {
    try {
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            return res.status(400).json({ message: "Email and password are required" });
        }
        let { email, password } = req.body;
        if (typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({ message: "Email and password are required" });
        }
        email = email.toLowerCase().trim();

        const user = await User.findOne({ email }).select("+password +passwordChangedAt");

        if (!user) {
            return res.status(400).json({
                message: "Invalid credentials",
            });
        }

        const match = await bcrypt.compare(password, user.password);

        if (!match) {
            return res.status(400).json({
                message: "Invalid credentials",
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({ message: "Server authentication is not configured" });
        }

        const token = jwt.sign({
            userId: user._id,
            passwordVersion: user.passwordChangedAt?.getTime() || 0,
        }, process.env.JWT_SECRET, { expiresIn: "1h" });

        res.status(200).json({
            message: "User logged in successfully",
            token,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
            },
        });
    } catch (error) {
        console.error("Login failed", { name: error?.name, code: error?.code });
        res.status(500).json({ message: "Server error" });
    }
};

const getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.userId).select(
            "-password -securityQuestion -securityAnswerHash -resetPasswordToken -resetPasswordExpires"
        );
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        res.status(200).json(user);
    } catch (error) {
        console.error("Failed to retrieve profile", { name: error?.name, code: error?.code });
        res.status(500).json({ message: "Server error" });
    }
};

const updateProfile = async (req, res) => {
    try {
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            return res.status(400).json({ message: "Invalid profile payload" });
        }
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        if (
            typeof req.body.name === "string" &&
            (!req.body.name.trim() || req.body.name.trim().length > 100)
        ) {
            return res.status(400).json({ message: "Please provide a valid name" });
        }
        if (
            typeof req.body.email === "string" &&
            !isValidEmail(req.body.email.trim())
        ) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }

        if (typeof req.body.name === "string") {
            user.name = req.body.name.trim();
        }
        if (typeof req.body.email === "string") {
            const nextEmail = req.body.email.toLowerCase().trim();
            if (nextEmail !== user.email) {
                const existingUser = await User.findOne({ email: nextEmail });
                if (existingUser && existingUser._id.toString() !== user._id.toString()) {
                    return res.status(409).json({ message: "Email address is already in use" });
                }
            }
            user.email = nextEmail;
        }

        const updatedUser = await user.save();

        res.status(200).json({
            _id: updatedUser._id,
            name: updatedUser.name,
            email: updatedUser.email,
        });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ message: "Email address is already in use" });
        }
        console.error("Profile update failed", { name: error?.name, code: error?.code });
        res.status(500).json({ message: "Server error" });
    }
};

const deleteAccount = async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        // Delete all tasks belonging to the user
        await Task.deleteMany({ user: req.userId });

        // Delete the user account
        await user.deleteOne();

        res.status(200).json({ message: "Account deleted successfully" });
    } catch (error) {
        console.error("Account deletion failed", { name: error?.name, code: error?.code });
        res.status(500).json({ message: "Server error" });
    }
};

const forgotPassword = async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.trim()) {
            return res.status(400).json({ message: "Email address is required" });
        }

        const email = rawEmail.toLowerCase().trim();
        const genericMessage =
            "If an account with that email exists, a password reset link has been sent.";

        const smtpConfigured = Boolean(
            process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
        );
        const configuredFrontendUrl =
            process.env.FRONTEND_URL ||
            (process.env.NODE_ENV !== "production" ? "http://localhost:4200" : "");
        if (process.env.NODE_ENV === "production" && (!smtpConfigured || !configuredFrontendUrl)) {
            return res.status(503).json({
                message: "Password reset is temporarily unavailable",
            });
        }

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(200).json({ message: genericMessage });
        }

        const resetToken = crypto.randomBytes(32).toString("hex");
        user.resetPasswordToken = hashResetToken(resetToken);
        user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();

        const baseOrigin = configuredFrontendUrl.split(",")[0].trim().replace(/\/$/, "");
        const resetUrl = `${baseOrigin}/reset-password#token=${resetToken}`;

        if (smtpConfigured) {
            try {
                await sendResetEmail(user.email, resetUrl);
                return res.status(200).json({ message: genericMessage });
            } catch (mailError) {
                user.resetPasswordToken = null;
                user.resetPasswordExpires = null;
                await user.save();
                console.error("Failed to send password reset email", {
                    name: mailError?.name,
                    code: mailError?.code,
                });
                return res.status(200).json({ message: genericMessage });
            }
        }

        return res.status(200).json({
            message: genericMessage,
            devMode: true,
            resetToken,
            resetUrl,
        });
    } catch (error) {
        console.error("Password reset request failed", { name: error?.name, code: error?.code });
        res.status(500).json({ message: "Server error" });
    }
};

const resetPassword = async (req, res) => {
    try {
        const token = req.body?.token;
        const password = req.body?.password;

        if (!token || typeof token !== "string" || !token.trim()) {
            return res.status(400).json({ message: "Reset token is required" });
        }

        if (!isValidPassword(password)) {
            return res.status(400).json({
                message: "Password must be between 8 and 128 characters",
            });
        }

        const hashedToken = hashResetToken(token.trim());
        const passwordHash = await bcrypt.hash(password, 10);
        const user = await User.findOneAndUpdate(
            {
                resetPasswordToken: hashedToken,
                resetPasswordExpires: { $gt: new Date() },
            },
            {
                $set: {
                    password: passwordHash,
                    passwordChangedAt: new Date(),
                    resetPasswordToken: null,
                    resetPasswordExpires: null,
                },
            },
            { new: true, runValidators: true }
        );

        if (!user) {
            return res.status(400).json({
                message: "Invalid or expired password reset token",
            });
        }

        res.status(200).json({
            message: "Password reset successful. You can now log in.",
        });
    } catch (error) {
        console.error("Password reset failed", { name: error?.name, code: error?.code });
        res.status(500).json({ message: "Server error" });
    }
};

module.exports = {
    register,
    login,
    getProfile,
    updateProfile,
    deleteAccount,
    forgotPassword,
    resetPassword
};