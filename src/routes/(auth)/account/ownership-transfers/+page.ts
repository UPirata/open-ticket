import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { error, fail, type Actions } from '@sveltejs/kit';
import * as m from '$lib/paraglide/messages.js';
import {
	ownershiptransfersCancelByRecipient,
	ownershiptransfersListMine
} from '$lib/api/generated';
import type { OwnershipTransferSchema } from '$lib/api/generated/types.gen';
import { getApiFailure } from '$lib/srv/api-result';
import { log } from '$lib/srv/logger';
import { transferErrorMessage } from '$lib/utils/ownership-transfer';
import type { PageLoad } from './$types';

interface LoadResult {
	transfers: OwnershipTransferSchema[];
	loadError: string | null;
}

export const load: PageLoad = async ({ parent, cookies = staticCookies, fetch }): Promise<LoadResult> => {
	const { features } = await parent();
	// Fail-closed flag: the page does not exist while ownership transfer is off.
	if (!features?.ownership_transfer) error(404, m['serverErrors.common.notFound']());

	const accessToken = cookies.get('access_token');
	try {
		const result = await ownershiptransfersListMine({
			headers: { Authorization: `Bearer ${accessToken}` },
			// event.fetch so handleFetch forwards the tenant Origin (#1070)
			fetch
		});
		const failure = getApiFailure(result);
		if (failure || !result.data) {
			log.error('ownership_transfer_list_failed', { status: failure?.status });
			return {
				transfers: [],
				loadError: transferErrorMessage({
					status: failure?.status ?? 0,
					body: failure?.body,
					headers: result.response?.headers
				})
			};
		}
		return { transfers: result.data, loadError: null };
	} catch (e) {
		log.error('ownership_transfer_list_failed', { error: e });
		return {
			transfers: [],
			loadError: transferErrorMessage({ status: 0, body: undefined })
		};
	}
};

// static build: form actions need a server; removed
