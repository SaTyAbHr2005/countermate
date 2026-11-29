import { handleAuth } from '../backend/accounts';
import { productionAccountDeps } from '../backend/accountDeps';

const handle = (request: Request) => handleAuth(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
