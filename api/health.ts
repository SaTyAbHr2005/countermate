import { getDb } from '../backend/db.js';
import { handleHealth } from '../backend/health.js';

export function GET(): Promise<Response> {
  return handleHealth({ env: process.env, getDb });
}
