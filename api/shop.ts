import { handleShop } from '../backend/accounts';
import { productionAccountDeps } from '../backend/accountDeps';

const handle = (request: Request) => handleShop(request, productionAccountDeps());

export const GET = handle;
export const PUT = handle;
