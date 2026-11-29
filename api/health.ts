import { getDb } from '../backend/db';
import { handleHealth } from '../backend/health';

export function GET(): Promise<Response> {
  return handleHealth({ env: process.env, getDb });
}
