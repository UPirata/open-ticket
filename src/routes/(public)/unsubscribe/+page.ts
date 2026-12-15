import type { PageLoad } from './$types';
import { buildSeo } from '$lib/seo';

export const load: PageLoad = async ({ url, data, parent }) => {
	// Extract token from URL query parameter
	const token = url.searchParams.get('token');
	const { tenant } = await parent();
	const seo = buildSeo({ kind: 'auth', url, lang: 'en', page: 'unsubscribe', tenant });

	return {
		...data,
		token,
		seo
	};
};


// ---- static build: moved from +page.server.ts ----
import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import type { PageLoad } from './$types';
import { readUnsubscribeToken } from '$lib/utils/unsubscribe-token';
import { resolveReturnTarget } from '$lib/srv/tenant-canonical';

// Decoded (not verified) so expired/malformed links show the invalid-link
// state on load rather than failing at submit (#982). Server-side on purpose:
// the expiry check then uses the server clock, not a possibly skewed device
// clock, and SSR and hydration can't disagree about a token expiring between
// the two runs of a universal load.
//
// `returnTo` (#1070): when the email was triggered from a custom domain the
// backend adds `return_host`; a validated one lets the success state link back
// to that domain's root (no token, no query).
// static build: load already set in existing +page.ts
