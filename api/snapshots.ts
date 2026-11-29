import { handleSnapshots } from '../backend/accounts';
import { productionAccountDeps } from '../backend/accountDeps';

const handle = (request: Request) => handleSnapshots(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
