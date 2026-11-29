import { handleAuth } from '../server/accounts';
import { productionAccountDeps } from '../server/accountDeps';

const handle = (request: Request) => handleAuth(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
