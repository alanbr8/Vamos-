import { createHash } from 'node:crypto';

// Never retain email addresses in the limiter keys.
export function accountTracker(req: {body?: {email?: unknown}; ip?: string}): Promise<string> {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().normalize('NFC').toLowerCase() : '';
  return Promise.resolve(createHash('sha256').update(email || req.ip || 'unknown').digest('hex'));
}
