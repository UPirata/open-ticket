import type { Actions, PageServerLoad } from './$types';
import { ownershiptransfersConfirmTransfer } from '$lib/api/generated/sdk.gen';
import { guardTransferLinkPage, runTokenAction } from '$lib/server/ownership-transfer-link';

// The load makes no API call: a mail scanner that opens the link must not burn the token.
// static build: load moved to universal +page.ts

export const actions: Actions = {
	confirm: ({ request, fetch }) =>
		runTokenAction(
			request,
			(token) => ownershiptransfersConfirmTransfer({ body: { token }, fetch }),
			'ownership_transfer_confirm_error'
		)
};
