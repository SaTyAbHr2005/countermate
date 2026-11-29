import { handlePromo, productionDeps } from '../server/promo';

export function POST(request: Request): Promise<Response> {
  return handlePromo(request, productionDeps());
}
