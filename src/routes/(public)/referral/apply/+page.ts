import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { error, fail } from '@sveltejs/kit';
import type { Actions, PageLoad } from './$types';
import { referralApply } from '$lib/api/generated/sdk.gen';
import { getFeatures } from '$lib/srv/features';
import { log } from '$lib/srv/logger';
import { buildSeo } from '$lib/seo';
import { resolveLang } from '$lib/seo/server';
import {
	readReferralConflict,
	referralApplicationSchema,
	trimApplicationInput,
	type ReferralApplicationInput,
	type ReferralApplicationIssue
} from '$lib/schemas/referral';

/**
 * Public referral-program application (FE #938, BE #987).
 *
 * SSR + a form action rather than a client-side fetch, for three reasons:
 *  - the feature flag has to 404 the ROUTE, not merely hide a button;
 *  - `POST /referral/apply` is throttled 10/day/IP, and the SSR path carries
 *    the visitor's real IP to the backend (`handleFetch` sets X-Real-IP /
 *    X-Forwarded-For), so the throttle still counts the right party;
 *  - it works with JavaScript off.
 */

/**
 * What went wrong, as a stable key. The action never returns prose: the page
 * owns the copy so it can be translated. Field keys land on the field they
 * blame, `form` keys render as the banner above the form.
 */
export type ReferralApplyErrorKey =
	ReferralApplicationIssue | 'code_taken' | 'pending' | 'throttled' | 'generic';

export interface ReferralApplyErrors {
	email?: ReferralApplyErrorKey;
	code?: ReferralApplyErrorKey;
	note?: ReferralApplyErrorKey;
	form?: ReferralApplyErrorKey;
}

/**
 * Every failure answers with the SAME shape, through this one helper.
 * Returning object literals per branch made SvelteKit infer a union of narrow
 * shapes (`{ form: 'throttled' }` has no `email` key), and the page then could
 * not read `errors.email` without a cast.
 */
interface ReferralApplyFailure {
	errors: ReferralApplyErrors;
	values: ReferralApplicationInput;
}

function applyFailure(status: number, failure: ReferralApplyFailure) {
	return fail(status, failure);
}

export const load: PageLoad = async ({ fetch, url, request = undefined as unknown as Request }) => {
	const features = await getFeatures(fetch);
	if (!features.referral_applications) {
		// The same answer the backend gives while applications are closed. Not a
		// redirect: there is nothing at this URL to redirect to.
		error(404, m['serverErrors.common.notFound']());
	}

	const lang = resolveLang((request ?? staticRequest(url)));
	// No email prefill here: `locals.user` is the MINIMAL JWT-derived variant on
	// most requests (the backend's access token carries no email claim), so the
	// page fills the field from the in-memory auth store once it hydrates.
	return { seo: buildSeo({ kind: 'referral-apply', url, lang }) };
};

// static build: form actions need a server; removed
