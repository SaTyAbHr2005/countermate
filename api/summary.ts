import { handleSummary } from '../backend/accounts.js';
import { productionAccountDeps } from '../backend/accountDeps.js';

export function GET(request: Request): Promise<Response> {
  return handleSummary(request, productionAccountDeps());
}
