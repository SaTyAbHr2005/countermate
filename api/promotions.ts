import { handlePromotions } from '../backend/accounts.js';
import { productionAccountDeps } from '../backend/accountDeps.js';

const handle = (request: Request) => handlePromotions(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
