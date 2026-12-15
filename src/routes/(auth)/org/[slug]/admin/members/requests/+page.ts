import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// The standalone requests page is retired (PR④): the Members-area Applications
// tab absorbed the membership-application model. Permanent redirect keeps old
// bookmarks/notification links working.
export const load: PageLoad = async ({ params }) => {
	throw redirect(301, `/org/${params.slug}/admin/members?tab=applications`);
};
