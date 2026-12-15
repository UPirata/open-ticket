import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { fail, type Actions } from '@sveltejs/kit';
import {
	accountDeleteAccountRequest,
	accountExportData,
	attendeenamesharingGetSharing,
	attendeenamesharingSetSharing
} from '$lib/api/generated';
import { backendMessage } from '$lib/utils/api-error-detail';
import { isImpersonatedSessionError } from '$lib/utils/impersonation';
import { log } from '$lib/srv/logger';
import { getApiFailure } from '$lib/srv/api-result';
import { getFeatures } from '$lib/srv/features';

import type { PageLoad } from './$types';

/**
 * Whether organizations may receive the user's name in webhook messages (#1371).
 * `null` means the state could not be read: the page still works and shows the
 * section with an error line and no toggle.
 *
 * Held behind the fail-closed `org_webhooks` platform flag: with it off (or
 * `/version` unreachable) the API is not called and the section is not shown.
 */
export const load: PageLoad = async ({ cookies = staticCookies, fetch }) => {
	const features = await getFeatures(fetch);
	if (features.org_webhooks !== true) {
		return { attendeeNameSharing: null, attendeeNameSharingEnabled: false };
	}
	const accessToken = cookies.get('access_token');
	if (!accessToken) return { attendeeNameSharing: null, attendeeNameSharingEnabled: true };
	try {
		const result = await attendeenamesharingGetSharing({
			headers: { Authorization: `Bearer ${accessToken}` },
			// event.fetch so handleFetch forwards the tenant Origin (#1070)
			fetch
		});
		const failure = getApiFailure(result);
		if (failure || !result.data) {
			log.error('attendee_name_sharing_load_failed', { status: failure?.status });
			return { attendeeNameSharing: null, attendeeNameSharingEnabled: true };
		}
		return { attendeeNameSharing: result.data.shared, attendeeNameSharingEnabled: true };
	} catch (error) {
		log.error('attendee_name_sharing_load_failed', { error });
		return { attendeeNameSharing: null, attendeeNameSharingEnabled: true };
	}
};

// static build: form actions need a server; removed
