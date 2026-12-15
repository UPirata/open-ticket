import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { fail, redirect, isRedirect } from '@sveltejs/kit';
import type { Actions, PageLoad } from './$types';
import { loginSchema, otpSchema } from '$lib/schemas/auth';
import {
	accountResendVerificationEmail,
	authObtainToken,
	authObtainTokenWithOtp
} from '$lib/api/client';
import { extractErrorMessage } from '$lib/utils/errors';
import { classifyOtpFailure, totpLockedMessage } from '$lib/utils/totp-lock';
import { establishSession, sessionRememberMe } from '$lib/srv/session';
import { dropClaimedEventToken } from '$lib/srv/token-claim';
import { getDemoMode, getSsoProviders } from '$lib/srv/features';
import { log } from '$lib/srv/logger';
import { textField } from '$lib/srv/form';
import { buildSeo } from '$lib/seo';
import { resolveLang } from '$lib/seo/server';
import { registrationReturnUrl, safeReturnUrl } from '$lib/utils/safe-redirect';

/**
 * The backend refuses password login for an account whose email is not
 * verified yet: 403 with `code: "email_not_verified"`. Match on the code,
 * never on the translated `detail`.
 */
function isEmailNotVerified(response: Response | undefined, error: unknown): boolean {
	return (
		response?.status === 403 &&
		typeof error === 'object' &&
		error !== null &&
		'code' in error &&
		error.code === 'email_not_verified'
	);
}

export const load: PageLoad = async ({ url, request = undefined as unknown as Request, fetch, locals = staticLocals }) => {
	const lang = resolveLang((request ?? staticRequest(url)));
	const seo = buildSeo({ kind: 'auth', url, lang, page: 'login', tenant: locals.tenant });
	// SSR the correct login variant: on demo backends the page shows a
	// demo-account dropdown instead of the email/password form. Deciding this
	// client-side (appStore fetching /version after mount) visibly SWAPPED the
	// form and ate credentials typed in the window (#596).
	const demo = await getDemoMode(fetch);
	const ssoProviders = await getSsoProviders(fetch);
	return { seo, demo, ssoProviders };
};

// static build: form actions need a server; removed
