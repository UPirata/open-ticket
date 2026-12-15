import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import type { PageLoad } from './$types';
import {
	notificationpreferenceGetPreferences,
	userpreferencesGetGeneralPreferences
} from '$lib/api/generated';
import { log } from '$lib/srv/logger';
import { plainOrNull } from '$lib/utils/plain-data';

export const load: PageLoad = async ({ cookies = staticCookies }) => {
	const accessToken = cookies.get('access_token');

	if (!accessToken) {
		return {
			notificationPreferences: null,
			generalPreferences: null
		};
	}

	try {
		const [notificationData, generalData] = await Promise.all([
			notificationpreferenceGetPreferences({
				headers: {
					Authorization: `Bearer ${accessToken}`
				}
			}),
			userpreferencesGetGeneralPreferences({
				headers: {
					Authorization: `Bearer ${accessToken}`
				}
			})
		]);

		return {
			notificationPreferences: plainOrNull(notificationData.data),
			generalPreferences: plainOrNull(generalData.data)
		};
	} catch (error) {
		log.error('preferences_fetch_failed', { error });
		return {
			notificationPreferences: null,
			generalPreferences: null
		};
	}
};

// No form actions needed - NotificationPreferencesForm handles API calls via TanStack Query
