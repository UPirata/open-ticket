import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { error, fail, type Actions } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import {
	accountMe,
	organizationadminownershiptransferCancelTransfer,
	organizationadminownershiptransferGetTransfer,
	organizationadminownershiptransferStartTransfer
} from '$lib/api/generated/sdk.gen';
import type { PreviousOwnerRole } from '$lib/api/generated/types.gen';
import { getApiFailure } from '$lib/srv/api-result';
import { textField } from '$lib/srv/form';
import { log } from '$lib/srv/logger';
import { transferErrorCode, transferErrorMessage } from '$lib/utils/ownership-transfer';
import { plainOrNull } from '$lib/utils/plain-data';

/** Which input an API refusal belongs under; everything else is a form-level message. */
export type TransferFormField = 'password' | 'otp' | 'recipient_email_confirm';

export interface TransferFormValues {
	recipient_email: string;
	recipient_email_confirm: string;
	previous_owner_role: string;
}

const ROLES: readonly PreviousOwnerRole[] = ['stay_staff', 'leave'];

function authHeaders(accessToken: string | undefined): { Authorization: string } {
	return { Authorization: `Bearer ${accessToken ?? ''}` };
}

/**
 * Owner-only page for the organization ownership transfer (BE #1668).
 *   - platform flag off -> 404 (the page does not exist, even for the owner)
 *   - not the owner     -> 403
 * A 404 from the transfer endpoint means "no open transfer", not "page missing".
 * Any other failure to read it is shown as a message; the page never 500s.
 */
export const load: PageLoad = async ({ parent, params, cookies = staticCookies, fetch }) => {
	const { features, isOwner } = await parent();

	if (features?.ownership_transfer !== true) {
		throw error(404, m['ownershipTransfer.error.not_found']());
	}
	if (!isOwner) {
		throw error(403, m['ownershipTransfer.owner.ownerOnly']());
	}

	const headers = authHeaders(cookies.get('access_token'));

	const [transferResult, meResult] = await Promise.all([
		organizationadminownershiptransferGetTransfer({
			path: { slug: params.slug },
			headers,
			fetch
		}),
		accountMe({ headers, fetch }).catch(() => null)
	]);

	const totpActive = meResult?.data?.totp_active === true;

	const failure = getApiFailure(transferResult);
	if (!failure) {
		return { transfer: plainOrNull(transferResult.data), loadError: null, totpActive };
	}
	if (failure.status === 404) {
		return { transfer: null, loadError: null, totpActive };
	}
	log.warning('ownership_transfer_load_failed', { status: failure.status });
	return {
		transfer: null,
		loadError: transferErrorMessage({
			status: failure.status,
			body: failure.body,
			headers: transferResult.response?.headers
		}),
		totpActive
	};
};

function fieldFor(code: ReturnType<typeof transferErrorCode>, status: number, body: unknown) {
	if (code === 'invalid_password' || (status === 429 && isCode(body, 'password_locked'))) {
		return 'password' satisfies TransferFormField;
	}
	if (code === 'invalid_otp' || (status === 429 && isCode(body, 'totp_locked'))) {
		return 'otp' satisfies TransferFormField;
	}
	if (code === 'email_mismatch') return 'recipient_email_confirm' satisfies TransferFormField;
	return undefined;
}

function isCode(body: unknown, code: string): boolean {
	return typeof body === 'object' && body !== null && (body as { code?: unknown }).code === code;
}

// static build: form actions need a server; removed
