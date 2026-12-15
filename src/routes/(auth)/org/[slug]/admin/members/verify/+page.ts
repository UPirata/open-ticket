// The page IS a camera. There is nothing to server-render, and an SSR pass would
// only produce a viewfinder-shaped hole before hydration.
//
// Auth is not lost by turning SSR off: the `(auth)` guard lives in
// `hooks.server.ts` (`handleAuthGuard`), precisely because pages like this one
// cannot rely on a layout load. The permission gate is in `+page.server.ts`,
// which still runs.
export const ssr = false;


// ---- static build: moved from +page.server.ts ----
import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { canPerformAction } from '$lib/utils/permissions';

export const load: PageLoad = async ({ parent }) => {
	const { organization, isOwner, permissions } = await parent();

	// Mirrors the backend guard on
	// `GET /organization-admin/{slug}/members/verify/{code}` — door staff get this
	// permission by default, and it is deliberately NOT `manage_members`: verifying
	// a card at a door is not editing the roster.
	const canVerifyMembers =
		isOwner || canPerformAction(permissions, organization.id, 'check_in_attendees');

	if (!canVerifyMembers) {
		throw error(403, m['serverErrors.admin.permissionVerifyMembers']());
	}

	return { organization };
};
