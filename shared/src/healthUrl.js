import { isIP } from 'node:net';

const blockedMetadataHosts = new Set([
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'metadata.azure.internal',
  'instance-data'
]);

function isBlockedIpv4(address) {
  const parts = address.split('.').map(Number);
  const [a, b, c] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function ipv6ToBigInt(address) {
  let normalized = address.toLowerCase();
  if (normalized.includes('.')) {
    const separator = normalized.lastIndexOf(':');
    const ipv4 = normalized.slice(separator + 1).split('.').map(Number);
    const high = ((ipv4[0] << 8) | ipv4[1]).toString(16);
    const low = ((ipv4[2] << 8) | ipv4[3]).toString(16);
    normalized = `${normalized.slice(0, separator)}:${high}:${low}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[\da-f]{1,4}$/i.test(group))) return null;
  return groups.reduce((result, group) => (result << 16n) | BigInt(`0x${group}`), 0n);
}

function hasIpv6Prefix(value, network, bits) {
  return value >> BigInt(128 - bits) === network >> BigInt(128 - bits);
}

export function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !isBlockedIpv4(address);
  if (family !== 6) return false;

  const value = ipv6ToBigInt(address);
  if (value === null) return false;

  // Only global unicast space is eligible; exclude transition and documentation ranges.
  if (!hasIpv6Prefix(value, 0x20000000000000000000000000000000n, 3)) return false;
  if (
    hasIpv6Prefix(value, 0x20010000000000000000000000000000n, 23) ||
    hasIpv6Prefix(value, 0x20010db8000000000000000000000000n, 32) ||
    hasIpv6Prefix(value, 0x20020000000000000000000000000000n, 16) ||
    hasIpv6Prefix(value, 0x20010000000000000000000000000000n, 32)
  ) return false;
  return true;
}

/**
 * Syntactic and literal-address filtering for health-check URLs.
 * DNS answers must also be checked by the executor before connecting.
 */
export function isSafeHealthUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;

  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    blockedMetadataHosts.has(hostname)
  ) return false;

  const addressType = isIP(hostname);
  if (addressType) return isPublicAddress(hostname);
  return true;
}
