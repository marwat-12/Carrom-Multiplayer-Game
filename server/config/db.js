const mongoose = require('mongoose');

let usingMongo = false;

async function connectDatabase() {
  const uri = process.env.MONGODB_URI && process.env.MONGODB_URI.trim();
  if (!uri) {
    console.log('[DB] MONGODB_URI not set — running with built-in In-Memory DataStore (zero-config mode).');
    usingMongo = false;
    return false;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    usingMongo = true;
    console.log('[DB] Connected to MongoDB successfully.');
    return true;
  } catch (err) {
    console.error('[DB] MongoDB connection failed, falling back to In-Memory DataStore:', err.message);
    usingMongo = false;
    return false;
  }
}

function isMongoConnected() {
  return usingMongo && mongoose.connection.readyState === 1;
}

module.exports = {
  connectDatabase,
  isMongoConnected
};
