import { handleShop } from '../server/accounts';
import { productionAccountDeps } from '../server/accountDeps';

const handle = (request: Request) => handleShop(request, productionAccountDeps());

export const GET = handle;
export const PUT = handle;
