import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { error } from '@sveltejs/kit';
import { getSupportEmail } from '$lib/srv/features';
import type { PageLoad } from './$types';

// Custom domains talk exclusively to owner-only backend endpoints, and exist
// only for organizations a platform superuser enabled them for.
//   - not the owner  -> 403 (same as billing / integrations)
//   - not enabled    -> the page renders a "request it" state with the support
//                       address from /version, and never mounts the manager
//                       (whose every call would be refused)
export const load: PageLoad = async ({ parent, fetch }) => {
	const { isOwner, organization } = await parent();

	if (!isOwner) {
		throw error(403, m['serverErrors.admin.ownerOnlyCustomDomain']());
	}
	if (!organization.custom_domain_enabled) {
		return { customDomainEnabled: false, supportEmail: await getSupportEmail(fetch) };
	}

	return { customDomainEnabled: true, supportEmail: null };
};
