import { handlePromotions } from '../backend/accounts';
import { productionAccountDeps } from '../backend/accountDeps';

const handle = (request: Request) => handlePromotions(request, productionAccountDeps());

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
