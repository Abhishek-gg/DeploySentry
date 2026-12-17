import './config/env.js';
import http from 'node:http';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';

const port = Number(process.env.PORT) || 5000;
let server;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; shutting down`);

  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await disconnectDatabase();
    process.exitCode = 0;
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exitCode = 1;
  }
}

try {
  await connectDatabase(process.env.MONGODB_URI);
  server = http.createServer(app);
  server.listen(port, () => console.log(`API listening on port ${port}`));
  server.on('error', async (error) => {
    console.error('HTTP server error:', error);
    await shutdown('server error');
  });

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
} catch (error) {
  console.error('Failed to start API:', error);
  await disconnectDatabase().catch((closeError) => {
    console.error('Failed to close MongoDB connection:', closeError);
  });
  process.exitCode = 1;
}

