import { handlePromo, productionDeps } from '../backend/promo';

export function POST(request: Request): Promise<Response> {
  return handlePromo(request, productionDeps());
}
