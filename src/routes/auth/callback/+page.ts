import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { fail, redirect, isRedirect } from '@sveltejs/kit';
import type { Actions, PageLoad } from './$types';
import { authOidcExchange } from '$lib/api/client';
import { establishSession, sessionRememberMe } from '$lib/srv/session';
import { completeOtpChallenge, isOtpChallenge, otpPageHeaders } from '$lib/srv/otp-challenge';
import { textField } from '$lib/srv/form';
import { dropClaimedEventToken } from '$lib/srv/token-claim';
import { safeReturnUrl } from '$lib/utils/safe-redirect';
import { log } from '$lib/srv/logger';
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
export const load: PageLoad = async ({ url, cookies = staticCookies, fetch, locals = staticLocals, setHeaders = staticSetHeaders }) => {
	const token = url.searchParams.get('token');
	if (!token) {
		throw redirect(303, '/login?error=oidc_state');
	}

	try {
		const { data, response } = await authOidcExchange({ body: { token }, fetch });

		if (!response?.ok || !data) {
			log.warning('oidc_exchange_rejected', { status: response?.status });
			throw redirect(303, '/login?error=oidc_state');
		}

		if (isOtpChallenge(data)) {
			otpPageHeaders(setHeaders);
			return {
				otp: {
					tempToken: data.token,
					returnUrl: safeReturnUrl('return_url' in data ? data.return_url : null)
				}
			};
		}

		if (!('access' in data) || !('refresh' in data)) {
			log.warning('oidc_exchange_unexpected_shape');
			throw redirect(303, '/login?error=oidc_state');
		}

		const claimResults = await establishSession(
			cookies,
			{ access: data.access, refresh: data.refresh },
			sessionRememberMe(true, locals),
			fetch
		);

		throw redirect(303, dropClaimedEventToken(safeReturnUrl(data.return_url), claimResults));
	} catch (err) {
		if (isRedirect(err)) {
			throw err;
		}
		log.error('oidc_exchange_error', { error: err });
		throw redirect(303, '/login?error=oidc_state');
	}
};

// static build: form actions need a server; removed
