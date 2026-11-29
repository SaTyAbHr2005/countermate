import { handleAuth } from '../backend/accounts.js';
import { productionAccountDeps } from '../backend/accountDeps.js';

const handle = (request: Request) => handleAuth(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
