import { handleSnapshots } from '../server/accounts';
import { productionAccountDeps } from '../server/accountDeps';

const handle = (request: Request) => handleSnapshots(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
