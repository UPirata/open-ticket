import { fail, redirect, isRedirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { authOidcExchange } from '$lib/api/client';
import { establishSession, sessionRememberMe } from '$lib/server/session';
import { completeOtpChallenge, isOtpChallenge, otpPageHeaders } from '$lib/server/otp-challenge';
import { textField } from '$lib/server/form';
import { dropClaimedEventToken } from '$lib/server/token-claim';
import { safeReturnUrl } from '$lib/utils/safe-redirect';
import { log } from '$lib/server/logger';
import * as m from '$lib/paraglide/messages.js';

/**
 * OIDC hand-off landing. The backend 302s the browser here with a 60 s
 * single-use JWT in `?token`; we exchange it server-side for the normal
 * access/refresh pair, establish the session and redirect. Every path
 * redirects, except one: when the account has 2FA the exchange answers with a
 * temporary token, and the page renders the code step (the temp token lives
 * only in that form, never in a cookie or URL). IdP logins default to
 * persistent (remember-me).
 */
// static build: load moved to universal +page.ts

export const actions = {
	otp: async ({ request, fetch, cookies, locals, setHeaders }) => {
		const formData = await request.formData();
		const tempToken = textField(formData, 'tempToken');
		// Hidden fields are attacker-controlled: validate the target again.
		const returnUrl = safeReturnUrl(textField(formData, 'returnUrl'));

		const result = await completeOtpChallenge(tempToken, textField(formData, 'code'), fetch);

		if (result.ok) {
			const claimResults = await establishSession(
				cookies,
				{ access: result.access, refresh: result.refresh },
				sessionRememberMe(true, locals),
				fetch
			);
			throw redirect(303, dropClaimedEventToken(returnUrl, claimResults));
		}

		// The temp token is spent after a wrong code or the lock: start over.
		if (result.kind === 'wrong') throw redirect(303, '/login?error=oidc_otp');
		if (result.kind === 'locked') throw redirect(303, '/login?error=oidc_otp_locked');
		if (result.kind === 'error') throw redirect(303, '/login?error=oidc_state');

		// throttled / invalid_code_format: the token is intact, stay on the step.
		otpPageHeaders(setHeaders);
		return fail(result.kind === 'throttled' ? 429 : 400, {
			errors: {
				code:
					result.kind === 'throttled'
						? m['totpLock.rateLimited']()
						: (result.message ?? m['authValidation.otpLength']())
			},
			tempToken,
			returnUrl
		});
	}
} satisfies Actions;
