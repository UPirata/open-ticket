import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageLoad } from './$types';

/**
 * `/account` has no page of its own: the account area opens on Profile.
 * Guests never get here, the `(auth)` guard in hooks.server.ts sends them to
 * login first.
 */
export const load: PageLoad = () => {
	redirect(307, resolve('/(auth)/account/profile', {}));
};
