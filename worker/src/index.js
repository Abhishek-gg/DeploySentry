import cron from 'node-cron';
import { connectDatabase, disconnectDatabase } from '@deploysentry/server/config/database';
import '@deploysentry/server/config/env';
import Service from '@deploysentry/server/models/service';
import { runHealthCheck } from '@deploysentry/server/health-check';

const POLL_SCHEDULE = '*/5 * * * * *';
const nextRuns = new Map();
let polling = false;

async function scanServices() {
  if (polling) return;
  polling = true;
  try {
    const services = await Service.find({ isActive: true }).lean();
    const activeIds = new Set(services.map(({ _id }) => _id.toString()));
    for (const id of nextRuns.keys()) {
      if (!activeIds.has(id)) nextRuns.delete(id);
    }

    const now = Date.now();
    for (const service of services) {
      const id = service._id.toString();
      if (now < (nextRuns.get(id) ?? 0)) continue;
      nextRuns.set(id, now + service.checkInterval * 1000);

      void runHealthCheck(service)
        .then(({ skipped, healthCheck }) => {
          if (skipped) {
            console.info(`Health check already in progress for service ${id}`);
            return;
          }
          console.info(
            `Health check service=${id} status=${healthCheck.status} ` +
            `httpStatus=${healthCheck.statusCode ?? 'none'} responseMs=${healthCheck.responseTime}`
          );
        })
        .catch((error) => {
          const code = /^[A-Z0-9_]+$/.test(error?.code ?? '') ? error.code : 'UNKNOWN';
          console.error(`Health check execution failed for service ${id} (${code})`);
        });
    }
  } catch (error) {
    const code = /^[A-Z0-9_]+$/.test(error?.code ?? '') ? error.code : 'UNKNOWN';
    console.error(`Health check scheduler scan failed (${code})`);
  } finally {
    polling = false;
  }
}

export function startScheduler() {
  void scanServices();
  const task = cron.schedule(POLL_SCHEDULE, () => void scanServices());
  console.info(`Health check scheduler started (${POLL_SCHEDULE})`);
  return task;
}

async function startWorker() {
  await connectDatabase(process.env.MONGODB_URI);
  const task = startScheduler();
  let stopping = false;

  async function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    console.info(`${signal} received; stopping health check worker`);
    task.stop();
    await disconnectDatabase();
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startWorker().catch(async (error) => {
  const code = /^[A-Z0-9_]+$/.test(error?.code ?? '') ? error.code : 'UNKNOWN';
  console.error(`Health check worker failed to start (${code})`);
  await disconnectDatabase().catch(() => {});
  process.exitCode = 1;
});
