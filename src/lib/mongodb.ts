// src/lib/mongodb.ts
import mongoose, { Mongoose } from "mongoose";

const MONGODB_URI: string | undefined = process.env.MONGODB_URI;

/**
 * Global is used to maintain a cached connection across hot reloads in dev
 * and across warm invocations in serverless (e.g. Vercel).
 */
declare global {
  // eslint-disable-next-line no-var
  var _mongoose: {
    conn: Mongoose | null;
    promise: Promise<Mongoose> | null;
  } | undefined;
}

// Initialize global cache if it doesn't exist
const cached = (global._mongoose ??= { conn: null, promise: null });

const CONNECTION_OPTIONS = {
  bufferCommands: false,
  // Fail fast instead of hanging until the platform kills the function.
  // A healthy connection is normally established in well under a second.
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
};

function isConnected(conn: Mongoose | null): conn is Mongoose {
  return !!conn && conn.connection.readyState === 1;
}

async function dbConnect(): Promise<Mongoose> {
  if (isConnected(cached.conn)) return cached.conn;

  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI environment variable is not set");
  }

  // If a previous connection dropped, discard it (and any stale promise) so we
  // reconnect instead of reusing a dead connection.
  if (cached.conn && !isConnected(cached.conn)) {
    cached.conn = null;
    cached.promise = null;
    try {
      await mongoose.disconnect();
    } catch {
      // Ignore disconnect errors; the reconnect below will surface them.
    }
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, CONNECTION_OPTIONS)
      .then((conn) => {
        cached.conn = conn;
        return conn;
      })
      .catch((error) => {
        // Do not cache a rejected promise. If we did, one transient failure
        // (cold start, brief network/DB blip) would fail every subsequent
        // request on this warm instance until it was recycled.
        cached.promise = null;
        cached.conn = null;
        throw error;
      });
  }

  const connectionPromise = cached.promise;
  if (!connectionPromise) {
    throw new Error('Failed to initialize MongoDB connection');
  }

  cached.conn = await connectionPromise;
  return cached.conn;
}

export default dbConnect;
