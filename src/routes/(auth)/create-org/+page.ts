import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { redirect, fail, isRedirect, type Actions } from '@sveltejs/kit';
import { organizationCreateSchema } from '$lib/schemas/organization';
import { organizationCreateOrganization } from '$lib/api/generated/sdk.gen';
import type { PageLoad } from './$types';
import { extractErrorMessage } from '$lib/utils/errors';
import { readAttributionFromUrl } from '$lib/utils/attribution';
import { loginRedirectPath } from '$lib/srv/auth-guard';

export const load: PageLoad = async ({ locals = staticLocals, parent, url }) => {
	// Require authentication. Keep the query string so campaign tags (#1002)
	// survive the login round trip.
	if (!locals.user) {
		throw redirect(303, loginRedirectPath(url));
	}

	// Hide create-org when the capability is disabled on this instance.
	// Server stays the source of truth (POST still 403s); this avoids a dead end.
	const { features } = await parent();
	if (!features.organization_creation) {
		throw redirect(303, '/dashboard');
	}

	// Email only: `locals.user` carries the access token, which must never be
	// serialized into the SSR HTML / __data.json.
	return {
		user: { email: locals.user.email }
	};
};

// static build: form actions need a server; removed
