import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { redirect } from '@sveltejs/kit';
import { loginHref } from '$lib/utils/safe-redirect';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ cookies = staticCookies, url }) => {
	const accessToken = cookies.get('access_token');

	// Redirect to login if not authenticated. The client reads the token from
	// authStore (not from page data — that would serialize the JWT into HTML).
	if (!accessToken) {
		throw redirect(302, loginHref(url.pathname));
	}

	return {};
};
