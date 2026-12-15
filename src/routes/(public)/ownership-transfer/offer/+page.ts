import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { fail, type ActionFailure } from '@sveltejs/kit';
import type { Actions, PageLoad } from './$types';
import {
	accountMe,
	ownershiptransfersAcceptTransfer,
	ownershiptransfersCancelByToken,
	ownershiptransfersPreviewOffer
} from '$lib/api/generated/sdk.gen';
import type { OwnershipTransferOfferSchema } from '$lib/api/generated/types.gen';
import { getApiFailure } from '$lib/srv/api-result';
import { textField } from '$lib/srv/form';
import { log } from '$lib/srv/logger';
import {
	guardTransferLinkPage,
	runTokenAction,
	transferActionFailure,
	type LinkActionData
} from '$lib/srv/ownership-transfer-link';
import { transferErrorMessage } from '$lib/utils/ownership-transfer';
import * as m from '$lib/paraglide/messages.js';

export type OfferPageState =
	| { state: 'missing'; signedIn: boolean }
	| { state: 'error'; signedIn: boolean; message: string }
	| {
			state: 'ready';
			signedIn: boolean;
			totpActive: boolean;
			offer: OwnershipTransferOfferSchema;
	  };

async function readTotpActive(bearer: string | undefined, fetchFn: typeof fetch): Promise<boolean> {
	if (!bearer) return false;
	try {
		const me = await accountMe({
			headers: { Authorization: `Bearer ${bearer}` },
			fetch: fetchFn
		});
		return me.data?.totp_active === true;
	} catch (err) {
		log.error('ownership_transfer_offer_me_error', { error: err });
		return false;
	}
}

export const load: PageLoad = async ({
	parent,
	setHeaders = staticSetHeaders,
	url,
	fetch,
	locals = staticLocals
}): Promise<OfferPageState> => {
	await guardTransferLinkPage({ parent, setHeaders });
	const signedIn = Boolean(locals.user);
	const token = url.searchParams.get('token')?.trim() ?? '';
	if (!token) return { state: 'missing', signedIn };

	// The preview does not consume the token, so a mail scanner opening the link is safe.
	let result: Awaited<ReturnType<typeof ownershiptransfersPreviewOffer>>;
	try {
		result = await ownershiptransfersPreviewOffer({ body: { token }, fetch });
	} catch (err) {
		log.error('ownership_transfer_offer_preview_error', { error: err });
		return {
			state: 'error',
			signedIn,
			message: transferErrorMessage({ status: 0, body: undefined })
		};
	}
	const failure = getApiFailure(result);
	if (failure || !result.data) {
		return {
			state: 'error',
			signedIn,
			message: transferErrorMessage({
				status: failure?.status ?? 500,
				body: failure?.body,
				headers: result.response?.headers
			})
		};
	}
	const totpActive = signedIn ? await readTotpActive(locals.user?.accessToken, fetch) : false;
	return { state: 'ready', signedIn, totpActive, offer: result.data };
};

// static build: form actions need a server; removed
