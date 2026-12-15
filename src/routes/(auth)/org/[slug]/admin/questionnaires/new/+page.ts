import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ locals = staticLocals }) => {
	if (!locals.user) {
		throw error(401, m['serverErrors.common.unauthorized']());
	}

	// Deliberately returns nothing from `locals.user`: it carries the access
	// token, which must never be serialized into the SSR HTML / __data.json.
	return {};
};
