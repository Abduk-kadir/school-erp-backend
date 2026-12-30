import Redis from "ioredis";
import dotenv from "dotenv";

dotenv.config();

let redis = null;

if (process.env.USE_REDIS === "true") {
  console.log("✅ Redis enabled and connected.");

  redis = new Redis({
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASS || undefined,
    db: Number(process.env.REDIS_DB) || 0,
  });

  redis.on("error", (err) => {
    console.error("[Redis] Connection error:", err.message);
  });
} else {
  console.log("⚠️ Redis is disabled (USE_REDIS=false) — skipping connection.");
}

export { redis };
