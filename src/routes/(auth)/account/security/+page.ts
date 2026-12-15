import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { fail, type Actions, type RequestEvent } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import {
	otpSetupOtp,
	otpEnableOtp,
	otpDisableOtp,
	accountMe,
	accountEmailChangeRequest
} from '$lib/api/client';
import { z } from 'zod';
import { extractErrorMessage } from '$lib/utils/errors';
import {
	classifyOtpFailure,
	passwordLockedMessage,
	retryAfterToSeconds,
	totpLockedMessage
} from '$lib/utils/totp-lock';
import { isImpersonatedSessionError } from '$lib/utils/impersonation';
import { emailChangeRequestSchema } from '$lib/schemas/auth';
import { log } from '$lib/srv/logger';
import { plainOrNull } from '$lib/utils/plain-data';
import { textField } from '$lib/srv/form';

/**
 * Map a 429 from the enable/disable OTP routes: `totp_locked` is the
 * per-account failure lock (the page disables the code input), a 429 without
 * the code is the ordinary rate limit. Returns null for anything else.
 */
function otpRateFailure(response: Response | undefined, error: unknown) {
	const kind = classifyOtpFailure(response, error);
	if (kind === 'passwordLocked') {
		return fail(429, {
			errors: { password: passwordLockedMessage(response) },
			passwordLocked: true,
			retryAfterSeconds: retryAfterToSeconds(response?.headers?.get('Retry-After'))
		});
	}
	if (kind === 'locked') {
		return fail(429, {
			errors: { code: totpLockedMessage(response) },
			totpLocked: true,
			// Seconds until the lock lifts, so the page can re-enable code entry.
			retryAfterSeconds: retryAfterToSeconds(response?.headers?.get('Retry-After'))
		});
	}
	if (kind === 'throttled') {
		return fail(429, { errors: { code: m['totpLock.rateLimited']() } });
	}
	return null;
}

/** Not allowed in an impersonated (admin) session: its own message, never "invalid code". */
function impersonatedFailure() {
	return fail(403, {
		errors: { form: m['impersonation.actionUnavailable']() },
		impersonated: true
	});
}

/**
 * Validate the form (6-digit code + non-empty password), call the confirm
 * route and map every answer. `enable` and `disable` share this, so a new
 * backend answer is handled in both.
 */
async function confirmOtp<S extends object>(
	{ request, cookies }: Pick<RequestEvent, 'request' | 'cookies'>,
	call: typeof otpEnableOtp,
	opts: {
		success: S;
		failedMessage: string;
		logName: string;
	}
) {
	const accessToken = cookies.get('access_token');

	if (!accessToken) {
		return fail(401, { errors: { form: m['serverErrors.common.unauthorized']() } });
	}

	const formData = await request.formData();
	const code = textField(formData, 'code');
	const password = textField(formData, 'password');

	const codeSchema = z.string().length(6, m['serverErrors.account.codeMustBe6Digits']());
	const validation = codeSchema.safeParse(code);

	if (!validation.success) {
		return fail(400, {
			errors: { code: validation.error.issues[0].message }
		});
	}

	if (password.length === 0) {
		return fail(400, { errors: { password: m['totpLock.passwordRequired']() } });
	}

	try {
		const response = await call({
			body: { otp: validation.data, password },
			headers: { Authorization: `Bearer ${accessToken}` }
		});

		if (response.data) return opts.success;

		const status = response.response?.status;

		// Before the generic 403 branch: an impersonated session is also a 403.
		if (isImpersonatedSessionError(response.error)) return impersonatedFailure();

		const rateFailure = otpRateFailure(response.response, response.error);
		if (rateFailure) return rateFailure;

		if (response.error) {
			// 400: wrong password, no usable password, or (enable) 2FA already on.
			// The backend sends no code to tell them apart; the wrong password is by
			// far the most common, so the (already localized) detail goes under the
			// password field.
			if (status === 400) {
				return fail(400, {
					errors: {
						password: extractErrorMessage(response.error, m['totpLock.passwordRejected']())
					}
				});
			}
			return fail(403, {
				errors: {
					code: extractErrorMessage(response.error, m['serverErrors.account.invalidCodeTryAgain']())
				}
			});
		}

		return fail(500, { errors: { code: opts.failedMessage } });
	} catch (error) {
		log.error(opts.logName, { error });
		const errorMessage = extractErrorMessage(error, m['serverErrors.account.unexpectedError']());
		return fail(500, { errors: { code: errorMessage } });
	}
}

/**
 * Load current user's 2FA status
 * Fetches fresh user data from the API to ensure totp_active is up-to-date
 */
export const load: PageLoad = async ({ cookies = staticCookies, depends }) => {
	depends('app:user');

	const accessToken = cookies.get('access_token');

	if (!accessToken) {
		return {
			totpActive: false,
			user: null
		};
	}

	try {
		const { data } = await accountMe({
			headers: {
				Authorization: `Bearer ${accessToken}`
			}
		});

		return {
			totpActive: data?.totp_active || false,
			user: plainOrNull(data)
		};
	} catch (error) {
		log.error('security_user_fetch_failed', { error });
		return {
			totpActive: false,
			user: null
		};
	}
};

/**
 * Form actions for 2FA management
 */
// static build: form actions need a server; removed
