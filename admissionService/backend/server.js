
import express from "express";
import cors from "cors";
import session from "express-session";
import dotenv from "dotenv";
import path from "path";
import routes from "./routes/route.js";

dotenv.config();

const app = express();

const isProduction = process.env.NODE_ENV === "production";

app.use(cors({
    origin: [
        "http://localhost:3000",
        "http://localhost:5173",
    ],
    credentials: true,
}));

app.use(express.json());

app.use(session({
    name: "app.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 8, // 8 hours
        path: "/",
    },
}));

app.use("/api", routes);
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.listen(5000, () => {
    console.log("Server started on http://localhost:5000");
});