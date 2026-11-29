import { handlePromotions } from '../server/accounts';
import { productionAccountDeps } from '../server/accountDeps';

const handle = (request: Request) => handlePromotions(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
