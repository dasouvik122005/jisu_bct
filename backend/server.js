const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const dotenv = require("dotenv");

const connectDB = require("./config/db");

// Load environment variables first
dotenv.config();

if (process.env.NODE_ENV === "production") {
    const requiredVariables = ["MONGO_URI", "JWT_SECRET", "FRONTEND_URL"];
    const missingVariables = requiredVariables.filter((key) => !process.env[key]);
    if (missingVariables.length) {
        throw new Error(`Missing required environment variables: ${missingVariables.join(", ")}`);
    }
    if (process.env.JWT_SECRET.length < 32) {
        throw new Error("JWT_SECRET must be at least 32 characters in production");
    }
}

const app = express();
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

// Middleware
const allowedOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
        try {
            const parsedOrigin = new URL(origin);
            if (process.env.NODE_ENV === "production" && parsedOrigin.protocol !== "https:") {
                throw new Error("Production frontend origins must use HTTPS");
            }
            return parsedOrigin.origin;
        } catch {
            throw new Error(`Invalid FRONTEND_URL origin: ${origin}`);
        }
    })
if (process.env.NODE_ENV !== "production") {
    allowedOrigins.push(new URL("http://localhost:4200").origin);
}
app.use(helmet());
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(new URL(origin).origin)) {
            return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
    },
}));
app.use(express.json({ limit: "1mb" }));

app.get("/health/live", (req, res) => {
    res.status(200).json({ status: "ok" });
});

app.get("/health/ready", async (req, res, next) => {
    try {
        await connectDB();
        return res.status(200).json({ status: "ready" });
    } catch (error) {
        console.error("Readiness check failed", { name: error?.name, code: error?.code });
        return res.status(503).json({ status: "not-ready" });
    }
});

// DB Connection Middleware (Guarantees DB is connected before routing)
app.use(async (req, res, next) => {
    try {
        await connectDB();
        return next();
    } catch (error) {
        console.error("Database connection failed", { name: error?.name, code: error?.code });
        return res.status(503).json({ message: "Service temporarily unavailable" });
    }
});

const authRoutes = require("./routes/auth.routes");
const taskRoutes = require("./routes/task.routes");

app.use("/api/auth", authRoutes);
app.use("/api/tasks", taskRoutes);

// Routes
app.get("/", (req, res) => {
  res.send("API is running...");
});

app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

app.use((error, req, res, next) => {
    const status = error.message === "Origin not allowed by CORS"
        ? 403
        : error instanceof SyntaxError && error.status === 400
            ? 400
            : 500;
    console.error("Request failed", { status, name: error?.name });
    res.status(status).json({
        message: status === 403
            ? "Origin not allowed"
            : status === 400
                ? "Invalid JSON request body"
                : "Server error",
    });
});

// Port
const PORT = process.env.PORT || 5000;

// Start server (Only if not running in Vercel serverless environment)
if (process.env.NODE_ENV !== 'production' || process.env.RUN_LOCAL === 'true') {
  app.listen(PORT, () => {
    console.log(
      `Server running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`
    );
  });
}

// Export the app for Vercel Serverless Functions
module.exports = app;