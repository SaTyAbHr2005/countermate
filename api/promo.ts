import { handlePromo, productionDeps } from '../backend/promo.js';

export function POST(request: Request): Promise<Response> {
  return handlePromo(request, productionDeps());
}
