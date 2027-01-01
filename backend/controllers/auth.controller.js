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

const normalizeSecurityAnswer = (answer) => answer.trim().toLowerCase();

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
        let { name, email, password, securityQuestion, securityAnswer } = req.body;
        email = email.toLowerCase().trim();

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(400).json({
                message: "User already exists",
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const userData = {
            name,
            email,
            password: hashedPassword,
        };

        if (
            typeof securityQuestion === "string" &&
            securityQuestion.trim() &&
            typeof securityAnswer === "string" &&
            securityAnswer.trim()
        ) {
            userData.securityQuestion = securityQuestion.trim();
            userData.securityAnswerHash = await bcrypt.hash(
                normalizeSecurityAnswer(securityAnswer),
                10
            );
        }

        const user = new User(userData);

        await user.save();

        res.status(201).json({
            message: "User registered successfully",
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                securityQuestion: user.securityQuestion,
            },
        });
    } catch (error) {
        res.status(500).json({
            message: "Server error",
            error: error.message,
        });
    }
};

const login = async (req, res) => {
    try {
        let { email, password } = req.body;
        email = email.toLowerCase().trim();

        const user = await User.findOne({ email });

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

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET || 'fallback_secret_key_12345',
            { expiresIn: "1h" }
        );

        res.status(200).json({
            message: "User logged in successfully",
            token,
            user,
        });
    } catch (error) {
        res.status(500).json({
            message: "Server error",
            error: error.message,
        });
    }
};

const getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.userId).select(
            "-password -securityAnswerHash -resetPasswordToken -resetPasswordExpires"
        );
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        res.status(200).json(user);
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

const updateProfile = async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.name = req.body.name || user.name;
        user.email = req.body.email ? req.body.email.toLowerCase().trim() : user.email;

        if (
            typeof req.body.securityQuestion === "string" &&
            req.body.securityQuestion.trim()
        ) {
            user.securityQuestion = req.body.securityQuestion.trim();
        }

        if (
            typeof req.body.securityAnswer === "string" &&
            req.body.securityAnswer.trim()
        ) {
            user.securityAnswerHash = await bcrypt.hash(
                normalizeSecurityAnswer(req.body.securityAnswer),
                10
            );
        }

        const updatedUser = await user.save();

        res.status(200).json({
            _id: updatedUser._id,
            name: updatedUser.name,
            email: updatedUser.email,
            securityQuestion: updatedUser.securityQuestion,
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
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
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

const forgotPassword = async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.trim()) {
            return res.status(400).json({ message: "Email address is required" });
        }

        const email = rawEmail.toLowerCase().trim();
        const user = await User.findOne({ email });

        const genericMessage =
            "If an account with that email exists, a password reset link has been sent.";

        if (!user) {
            return res.status(200).json({ message: genericMessage });
        }

        const resetToken = crypto.randomBytes(32).toString("hex");
        user.resetPasswordToken = hashResetToken(resetToken);
        user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();

        const baseOrigin = (
            process.env.FRONTEND_URL ||
            req.headers.origin ||
            "http://localhost:4200"
        ).replace(/\/$/, "");
        const resetUrl = `${baseOrigin}/reset-password?token=${resetToken}`;

        const smtpConfigured = Boolean(
            process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
        );

        if (smtpConfigured) {
            try {
                await sendResetEmail(user.email, resetUrl);
                return res.status(200).json({ message: genericMessage });
            } catch (mailError) {
                user.resetPasswordToken = null;
                user.resetPasswordExpires = null;
                await user.save();
                return res.status(500).json({
                    message: "Failed to send password reset email",
                    error: mailError.message,
                });
            }
        }

        if (process.env.NODE_ENV === "production") {
            user.resetPasswordToken = null;
            user.resetPasswordExpires = null;
            await user.save();
            return res.status(503).json({
                message: "Password reset email service is not configured on the server",
            });
        }

        console.log(`[DEV] Password reset URL for ${user.email}: ${resetUrl}`);
        return res.status(200).json({
            message: genericMessage,
            devMode: true,
            resetToken,
            resetUrl,
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

const resetPassword = async (req, res) => {
    try {
        const token = req.body?.token || req.params?.token;
        const password = req.body?.password;

        if (!token || typeof token !== "string" || !token.trim()) {
            return res.status(400).json({ message: "Reset token is required" });
        }

        if (!password || typeof password !== "string" || password.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters long",
            });
        }

        const hashedToken = hashResetToken(token.trim());
        const user = await User.findOne({
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: new Date() },
        });

        if (!user) {
            return res.status(400).json({
                message: "Invalid or expired password reset token",
            });
        }

        user.password = await bcrypt.hash(password, 10);
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        await user.save();

        res.status(200).json({
            message: "Password reset successful. You can now log in.",
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

const getSecurityQuestion = async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.trim()) {
            return res.status(400).json({ message: "Email address is required" });
        }

        const email = rawEmail.toLowerCase().trim();
        const user = await User.findOne({ email });

        if (!user) {
            return res.status(404).json({
                message: "No account found with that email address.",
            });
        }

        if (!user.securityQuestion || !user.securityAnswerHash) {
            return res.status(400).json({
                message:
                    "No security question is set for this account. Please sign in and configure one in Account Settings.",
            });
        }

        return res.status(200).json({
            securityQuestion: user.securityQuestion,
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

const verifySecurityAnswer = async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        const securityAnswer = req.body?.securityAnswer;

        if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.trim()) {
            return res.status(400).json({ message: "Email address is required" });
        }

        if (
            !securityAnswer ||
            typeof securityAnswer !== "string" ||
            !securityAnswer.trim()
        ) {
            return res.status(400).json({ message: "Security answer is required" });
        }

        const email = rawEmail.toLowerCase().trim();
        const user = await User.findOne({ email });

        if (!user || !user.securityAnswerHash) {
            return res.status(400).json({
                message: "Unable to verify security answer for this account.",
            });
        }

        const isMatch = await bcrypt.compare(
            normalizeSecurityAnswer(securityAnswer),
            user.securityAnswerHash
        );

        if (!isMatch) {
            return res.status(400).json({
                message: "Incorrect security answer. Please try again.",
            });
        }

        const resetToken = crypto.randomBytes(32).toString("hex");
        user.resetPasswordToken = hashResetToken(resetToken);
        user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();

        return res.status(200).json({
            message: "Identity verified! Redirecting to reset your password.",
            resetToken,
        });
    } catch (error) {
        res.status(500).json({ message: "Server error", error: error.message });
    }
};

module.exports = {
    register,
    login,
    getProfile,
    updateProfile,
    deleteAccount,
    getSecurityQuestion,
    verifySecurityAnswer,
    forgotPassword,
    resetPassword
};