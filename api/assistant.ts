import { assistantDeps, handleAssistant } from '../backend/assistant.js';

export function POST(request: Request): Promise<Response> {
  return handleAssistant(request, assistantDeps());
}
