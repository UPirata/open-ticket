import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import type { Actions, PageLoad } from './$types';
import { ownershiptransfersConfirmTransfer } from '$lib/api/generated/sdk.gen';
import { guardTransferLinkPage, runTokenAction } from '$lib/srv/ownership-transfer-link';

// The load makes no API call: a mail scanner that opens the link must not burn the token.
export const load: PageLoad = async ({ parent, setHeaders = staticSetHeaders }) => {
	await guardTransferLinkPage({ parent, setHeaders });
	return {};
};

// static build: form actions need a server; removed
