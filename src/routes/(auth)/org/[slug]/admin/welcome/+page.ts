import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { loadSetupCounts } from '$lib/srv/org-setup';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ parent, locals = staticLocals, fetch, params }) => {
	const { isOwner, organization } = await parent();

	// Owners only: staff go straight to the dashboard.
	if (!isOwner) {
		throw redirect(303, resolve('/(auth)/org/[slug]/admin', { slug: params.slug }));
	}

	const user = locals.user;
	if (!user?.accessToken) {
		throw error(401, m['serverErrors.common.mustBeLoggedIn']());
	}

	const accessToken = user.accessToken;
	const setupCounts = await loadSetupCounts({
		orgId: organization.id,
		accessToken,
		fetch
	});

	return { setupCounts };
};
