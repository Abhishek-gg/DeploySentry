import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { isPublicAddress, isSafeHealthUrl } from '@deploysentry/shared/health-url';
import HealthCheck from '../models/HealthCheck.js';
import HealthCheckLock from '../models/HealthCheckLock.js';
import {
  allocateHealthCheckSequence,
  initializeIncidentState,
  processPendingHealthChecks
} from './incidentProcessor.js';

export const HEALTH_CHECK_TIMEOUT_MS = 8000;
const LOCK_LEASE_MS = 15000;
let lockIndexes;

function timeoutError() {
  const error = new Error('Health check timed out');
  error.code = 'ETIMEDOUT';
  return error;
}

function resolveAddresses(hostname) {
  return lookup(hostname, { all: true, verbatim: true });
}

function sendRequest(url, address, { signal }) {
  return new Promise((resolve, reject) => {
    const protocol = url.protocol === 'https:' ? https : http;
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      callback(value);
    };
    const onAbort = () => {
      const error = timeoutError();
      request.destroy(error);
      finish(reject, error);
    };

    const request = protocol.request({
      protocol: url.protocol,
      hostname,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      headers: {
        Accept: '*/*',
        'User-Agent': 'DeploySentry-HealthCheck/1.0',
        Connection: 'close'
      },
      agent: false,
      servername: isIP(hostname) ? undefined : hostname,
      lookup: (_requestedHost, options, callback) => {
        if (options?.all) callback(null, [{ address: address.address, family: address.family }]);
        else callback(null, address.address, address.family);
      }
    }, (response) => {
      const statusCode = response.statusCode ?? 0;
      // The status is sufficient for a health check; discard the body immediately.
      response.destroy();
      finish(resolve, { statusCode });
    });

    request.once('error', (error) => finish(reject, error));
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    else request.end();
  });
}

async function claimLock(serviceId, token, now) {
  lockIndexes ??= HealthCheckLock.init();
  await lockIndexes;
  try {
    const lock = await HealthCheckLock.findOneAndUpdate(
      { serviceId, $or: [{ leaseUntil: { $lte: now } }, { leaseUntil: { $exists: false } }] },
      { $set: { token, leaseUntil: new Date(now.getTime() + LOCK_LEASE_MS) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return lock?.token === token;
  } catch (error) {
    if (error?.code === 11000) return false;
    throw error;
  }
}

async function releaseLock(serviceId, token) {
  await HealthCheckLock.deleteOne({ serviceId, token });
}

function makeResult(statusCode, responseTime, errorMessage = null) {
  return {
    status: statusCode >= 200 && statusCode < 300 ? 'UP' : 'DOWN',
    statusCode: statusCode || null,
    responseTime: Math.max(0, Math.round(responseTime)),
    errorMessage
  };
}

function safeFailureMessage(error, stage) {
  if (error?.code === 'ETIMEDOUT') return 'Health check timed out';
  if (stage === 'dns') return 'DNS resolution failed';
  if (error?.code && /^[A-Z0-9_]+$/.test(error.code)) return `Connection failed (${error.code})`;
  return 'Connection failed';
}

/** Runs one pinned, bounded health request and persists its result. */
export async function runHealthCheck(service, dependencies = {}) {
  const serviceId = service?._id;
  if (!serviceId) throw new TypeError('A registered service is required');

  const token = randomUUID();
  const startedAt = performance.now();
  const lockAcquired = await claimLock(serviceId, token, new Date());
  if (!lockAcquired) return { skipped: true, healthCheck: null };

  try {
    await initializeIncidentState(service);
  } catch (error) {
    await releaseLock(serviceId, token);
    throw error;
  }

  const timeoutMs = dependencies.timeoutMs ?? HEALTH_CHECK_TIMEOUT_MS;
  const resolver = dependencies.resolveAddresses ?? resolveAddresses;
  const requester = dependencies.sendRequest ?? sendRequest;
  const controller = new AbortController();
  let stage = 'validation';
  let timeoutHandle;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => {
      controller.abort();
      reject(timeoutError());
    }, timeoutMs);
  });

  const operation = (async () => {
    const url = new URL(service.healthUrl);
    if (!isSafeHealthUrl(service.healthUrl)) {
      return makeResult(0, performance.now() - startedAt, 'Destination URL is not allowed');
    }

    stage = 'dns';
    const addresses = await resolver(url.hostname.replace(/^\[|\]$/g, ''));
    if (controller.signal.aborted) throw timeoutError();
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      return makeResult(0, performance.now() - startedAt, 'Destination resolves to a non-public address');
    }

    stage = 'request';
    const response = await requester(url, addresses[0], { signal: controller.signal });
    if (controller.signal.aborted) throw timeoutError();
    const code = response.statusCode;
    const message = code >= 300 && code < 400
      ? 'Redirect responses are not followed'
      : code < 200 || code >= 300
        ? `Unsuccessful HTTP status: ${code}`
        : null;
    const result = makeResult(code, performance.now() - startedAt, message);
    if (code >= 300 && code < 400) result.status = 'DOWN';
    return result;
  })();

  let result;
  try {
    result = await Promise.race([operation, timeoutPromise]);
  } catch (error) {
    result = makeResult(0, performance.now() - startedAt, safeFailureMessage(error, stage));
  } finally {
    clearTimeout(timeoutHandle);
  }

  try {
    const sequence = await allocateHealthCheckSequence(service);
    const healthCheck = await HealthCheck.create({ serviceId, sequence, ...result });
    await processPendingHealthChecks(service);
    return { skipped: false, healthCheck };
  } finally {
    await releaseLock(serviceId, token);
  }
}

