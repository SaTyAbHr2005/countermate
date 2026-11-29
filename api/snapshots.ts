import { handleSnapshots } from '../backend/accounts.js';
import { productionAccountDeps } from '../backend/accountDeps.js';

const handle = (request: Request) => handleSnapshots(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
