import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { fail, redirect, isRedirect } from '@sveltejs/kit';
import type { Actions, PageLoad } from './$types';
import { registerSchema } from '$lib/schemas/auth';
import { accountRegister, referralGetInvitation } from '$lib/api/generated/sdk.gen';
import { isReferralInviteId } from '$lib/schemas/referral';
import { extractErrorMessage } from '$lib/utils/errors';
import { registrationReturnUrl } from '$lib/utils/safe-redirect';
import { getDemoMode, getSsoProviders, getTurnstileSiteKey } from '$lib/srv/features';
import { log } from '$lib/srv/logger';
import { buildSeo } from '$lib/seo';
import { resolveLang } from '$lib/seo/server';

export const load: PageLoad = async ({ fetch, cookies = staticCookies, url, request = undefined as unknown as Request, locals = staticLocals }) => {
	// On demo backends the registration form is still reachable, but gated behind
	// a nudge overlay pushing the ready-made demo accounts (#600). Deciding this
	// server-side (getDemoMode is cached and fail-open) keeps the overlay in the
	// SSR render — no hydration-time swap. Non-demo backends see no overlay.
	const demo = await getDemoMode(fetch);
	const ssoProviders = await getSsoProviders(fetch);
	const turnstileSiteKey = await getTurnstileSiteKey(fetch);

	const lang = resolveLang((request ?? staticRequest(url)));
	const seo = buildSeo({ kind: 'auth', url, lang, page: 'register', tenant: locals.tenant });

	return {
		referralCodeFromCookie: cookies.get('referral_code') || '',
		referralInvite: await loadReferralInvite(fetch, url),
		demo,
		ssoProviders,
		turnstileSiteKey,
		seo
	};
};

/**
 * `?referral_invite=<application_id>` — an approved referral-program invite
 * that has not been used yet (FE #938, BE #987).
 *
 * Prefill ONLY. The invite id is never sent on registration: the backend
 * enrolls by matching the verified email, which is why the email the endpoint
 * returns is the one the form locks to. Anything that does not resolve to a
 * live invite (typo, already-used id, expired flag, backend down) degrades
 * SILENTLY to the ordinary registration form — a visitor who followed a stale
 * link must still be able to sign up.
 */
async function loadReferralInvite(
	fetch: typeof globalThis.fetch,
	url: URL
): Promise<{ email: string; code: string } | null> {
	const inviteId = url.searchParams.get('referral_invite');
	if (!isReferralInviteId(inviteId)) {
		return null;
	}
	try {
		const response = await referralGetInvitation({
			path: { application_id: inviteId },
			fetch
		});
		if (response.response?.status !== 200 || !response.data?.email) {
			return null;
		}
		return { email: response.data.email, code: response.data.code };
	} catch {
		return null;
	}
}

// static build: form actions need a server; removed
