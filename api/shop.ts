import { handleShop } from '../backend/accounts.js';
import { productionAccountDeps } from '../backend/accountDeps.js';

const handle = (request: Request) => handleShop(request, productionAccountDeps());

export const GET = handle;
export const PUT = handle;
export const DELETE = handle;
