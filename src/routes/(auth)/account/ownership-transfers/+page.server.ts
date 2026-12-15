import { error, fail, type Actions } from '@sveltejs/kit';
import * as m from '$lib/paraglide/messages.js';
import {
	ownershiptransfersCancelByRecipient,
	ownershiptransfersListMine
} from '$lib/api/generated';
import type { OwnershipTransferSchema } from '$lib/api/generated/types.gen';
import { getApiFailure } from '$lib/server/api-result';
import { log } from '$lib/server/logger';
import { transferErrorMessage } from '$lib/utils/ownership-transfer';
import type { PageServerLoad } from './$types';

interface LoadResult {
	transfers: OwnershipTransferSchema[];
	loadError: string | null;
}

// static build: load moved to universal +page.ts

export const actions: Actions = {
	cancel: async ({ request, cookies, fetch }) => {
		const transferId = (await request.formData()).get('transfer_id');
		if (typeof transferId !== 'string' || !transferId) {
			return fail(400, { cancelError: transferErrorMessage({ status: 400, body: undefined }) });
		}
		try {
			const result = await ownershiptransfersCancelByRecipient({
				path: { transfer_id: transferId },
				headers: { Authorization: `Bearer ${cookies.get('access_token')}` },
				fetch
			});
			const failure = getApiFailure(result);
			if (failure) {
				log.error('ownership_transfer_cancel_failed', { status: failure.status });
				return fail(failure.status === 0 ? 500 : failure.status, {
					cancelError: transferErrorMessage({
						status: failure.status,
						body: failure.body,
						headers: result.response?.headers
					})
				});
			}
			return { cancelled: true, transferId };
		} catch (e) {
			log.error('ownership_transfer_cancel_failed', { error: e });
			return fail(500, { cancelError: transferErrorMessage({ status: 0, body: undefined }) });
		}
	}
};
