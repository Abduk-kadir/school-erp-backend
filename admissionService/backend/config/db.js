import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import os from 'os';
import Redis from 'ioredis';

dotenv.config();

const USE_REDIS = process.env.USE_REDIS === 'true'; // ✅ Redis toggle flag

/* ---------------------------- Redis Initialization --------------------------- */
export const redis = USE_REDIS
  ? new Redis({
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASS || undefined,
      db: Number(process.env.REDIS_DB) || 0,
      lazyConnect: true,
      reconnectOnError: () => true,
      maxRetriesPerRequest: null,
      enableReadyCheck: true
    })
  : null;

if (USE_REDIS && redis) {
  redis.on('connect', () =>
    console.log(`🔗 [PID ${process.pid}] Redis connected`)
  );
  redis.on('ready', () =>
    console.log(`✅ [PID ${process.pid}] Redis ready`)
  );
  redis.on('error', (err) =>
    console.error(`❌ [PID ${process.pid}] Redis error: ${err.message}`)
  );

  (async () => {
    try {
      await redis.connect();
    } catch (err) {
      console.error(`❌ [PID ${process.pid}] Redis connect failed: ${err.message}`);
    }
  })();
} else {
  console.log(`⚠️ [PID ${process.pid}] Redis is disabled (USE_REDIS=false)`);
}

/* ---------------------------- Database Setup --------------------------- */
const dbConfigMap = {
  default: 'school_erp_lead_mgt'
};

const sequelizeInstances = Object.create(null);
const cpuCount = os.cpus().length;
const declaredWorkers = Number(process.env.WORKERS) || cpuCount;

const BASE_POOL_MAX = Number(process.env.DB_POOL_MAX) || 50;
const BASE_POOL_MIN = Number(process.env.DB_POOL_MIN) || 10;

const poolConfigPerProcess = {
  max: Math.max(1, Math.floor(BASE_POOL_MAX / declaredWorkers)),
  min: Math.max(0, Math.floor(BASE_POOL_MIN / declaredWorkers)),
  acquire: Number(process.env.DB_POOL_ACQUIRE) || 30000,
  idle: Number(process.env.DB_POOL_IDLE) || 10000,
  evict: Number(process.env.DB_POOL_EVICT) || 15000
};

const baseSequelizeOptions = {
  host: process.env.DB_HOST,
  dialect: 'mysql',
  logging: false,
  pool: poolConfigPerProcess,
  timezone: "+05:30",
  dialectOptions: {
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT) || 10000,
    dateStrings: true,
    typeCast: true
  },
  retry: {
    max: 2
  }
};

function createSequelize(dbName) {
  console.log(`🔗 [PID ${process.pid}] Creating Sequelize pool for DB: ${dbName}`);
  return new Sequelize(
    dbName,
    process.env.DB_USER,
    process.env.DB_PASS,
    baseSequelizeOptions
  );
}

/* ----------------------------- Get DB Instance ----------------------------- */
export function getDB(academicYearId) {
  const dbName = dbConfigMap[academicYearId] || dbConfigMap.default;
  let instance = sequelizeInstances[dbName];
  if (!instance) {
    instance = createSequelize(dbName);
    sequelizeInstances[dbName] = instance;
  }
  return instance;
}

/* --------------------------- Health Check Loop --------------------------- */
const HEALTH_CHECK_MS = Number(process.env.DB_HEALTH_CHECK_MS) || 60000;
const healthTimer = setInterval(async () => {
  const entries = Object.entries(sequelizeInstances);
  if (!entries.length) return;

  for (const [dbName, instance] of entries) {
    try {
      await instance.authenticate();
      console.log(`[PID ${process.pid}] ✅ DB ${dbName} healthy`);
    } catch (err) {
      console.error(`[PID ${process.pid}] ❌ DB ${dbName} unhealthy: ${err.message}`);
      try {
        await instance.close();
      } catch {}
      delete sequelizeInstances[dbName];

      try {
        sequelizeInstances[dbName] = createSequelize(dbName);
        await sequelizeInstances[dbName].authenticate();
        console.log(`[PID ${process.pid}] 🔁 DB ${dbName} re-established`);
      } catch (reErr) {
        console.error(`[PID ${process.pid}] ⛔ Failed to re-establish ${dbName}: ${reErr.message}`);
        delete sequelizeInstances[dbName];
      }
    }
  }
}, HEALTH_CHECK_MS);

healthTimer.unref?.();

/* ------------------------------ Cached Query ----------------------------- */
export async function cachedQuery(sequelize, sql, replacements = {}, opts = {}) {
  const namespace = opts.namespace ?? 'sql';
  const ttl = Number(opts.ttl ?? 60);
  const cacheKey = opts.cacheKey ? `${namespace}:${opts.cacheKey}` : null;

  const runDB = async () => {
    const [results] = await sequelize.query(sql, { replacements });
    return results;
  };

  if (!USE_REDIS || !redis || !cacheKey) {
    // 🔸 Redis disabled or no cacheKey → fallback directly
    return runDB();
  }

  try {
    const cached = await redis.get(cacheKey);
    if (cached) {
      console.log(`[PID ${process.pid}] ⚡ Cache hit: ${cacheKey}`);
      return JSON.parse(cached);
    }
    console.log(`[PID ${process.pid}] 🔍 Cache miss: ${cacheKey}`);

    const results = await runDB();
    await redis.set(cacheKey, JSON.stringify(results), 'EX', ttl);
    console.log(`[PID ${process.pid}] 💾 Cache set: ${cacheKey} (TTL ${ttl}s)`);
    return results;
  } catch (err) {
    console.error(`[PID ${process.pid}] Redis cache error: ${err.message}`);
    return runDB();
  }
}

/* ------------------------------ Graceful Close ----------------------------- */
export async function closeAllDBs() {
  const entries = Object.entries(sequelizeInstances);
  for (const [dbName, instance] of entries) {
    try {
      await instance.close();
      console.log(`[PID ${process.pid}] Closed Sequelize pool for DB: ${dbName}`);
    } catch (err) {
      console.error(`[PID ${process.pid}] Error closing DB ${dbName}: ${err.message}`);
    } finally {
      delete sequelizeInstances[dbName];
    }
  }

  if (USE_REDIS && redis && redis.status !== 'end') {
    try {
      await redis.quit();
      console.log(`[PID ${process.pid}] Redis connection closed`);
    } catch (err) {
      console.error(`[PID ${process.pid}] Error closing Redis: ${err.message}`);
    }
  }
}

const shutdown = async (signal) => {
  console.log(`[PID ${process.pid}] ${signal} received → shutting down gracefully...`);
  clearInterval(healthTimer);
  await closeAllDBs();
  process.exit(0);
};

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('beforeExit', async () => {
  clearInterval(healthTimer);
  await closeAllDBs();
});
