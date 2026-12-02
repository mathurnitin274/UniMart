const mongoose = require('mongoose');

/**
 * Connects to MongoDB.
 *
 * Resolution order:
 *   1. MONGODB_URI from the environment
 *   2. mongodb://127.0.0.1:27017/unimart  (local dev default)
 *
 * The connection is attempted against the primary URI; if a remote URI fails
 * (DNS failure, dead cluster, network block) we retry once against the local
 * instance so a machine with a running `mongod` still boots.
 */
const DEFAULT_LOCAL_URI = 'mongodb://127.0.0.1:27017/unimart';

const maskUri = (uri) => {
  try {
    return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@');
  } catch {
    return uri;
  }
};

const connectTo = async (uri) => {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
  });
  return mongoose.connection;
};

const connectDB = async () => {
  const primary = process.env.MONGODB_URI || DEFAULT_LOCAL_URI;

  try {
    const conn = await connectTo(primary);
    console.log(`MongoDB connected: ${conn.host}/${conn.name} (${maskUri(primary)})`);
    return conn;
  } catch (error) {
    console.error(`MongoDB primary connection failed: ${error.message}`);

    // Remote URI is unusable — fall back to a local mongod when available.
    if (primary !== DEFAULT_LOCAL_URI) {
      try {
        const conn = await connectTo(DEFAULT_LOCAL_URI);
        console.warn(
          `Falling back to local MongoDB at ${DEFAULT_LOCAL_URI}. ` +
            'Update MONGODB_URI in backend/.env to silence this warning.'
        );
        return conn;
      } catch (localError) {
        console.error(`Local MongoDB also unavailable: ${localError.message}`);
      }
    }

    console.error(
      'Could not reach any MongoDB instance. Start MongoDB locally (it listens on 127.0.0.1:27017) ' +
        'or set MONGODB_URI in backend/.env to a reachable connection string.'
    );
    throw error;
  }
};

module.exports = connectDB;
module.exports.DEFAULT_LOCAL_URI = DEFAULT_LOCAL_URI;
