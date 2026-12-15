import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { requireWebhooksAccess } from '../gate';
import type { PageLoad } from './$types';

// Gate only. The page fetches destinations on the client with the user's token.
export const load: PageLoad = async ({ parent }) => {
	await requireWebhooksAccess(parent);
};
