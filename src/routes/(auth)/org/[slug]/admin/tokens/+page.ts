import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ parent }) => {
	// Just inherit from parent layout (organization data)
	await parent();
	return {};
};
