import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { fail, type Actions } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { accountMe, accountUpdateProfile } from '$lib/api/generated';
import { profileUpdateSchema } from '$lib/schemas/profile';
import { extractErrorMessage } from '$lib/utils/errors';
import { log } from '$lib/srv/logger';
import { plainOrNull } from '$lib/utils/plain-data';

export const load: PageLoad = async ({ cookies = staticCookies }) => {
	const accessToken = cookies.get('access_token');

	if (!accessToken) {
		return {
			user: null
		};
	}

	let user: Awaited<ReturnType<typeof accountMe>>['data'];
	try {
		const { data } = await accountMe({
			headers: {
				Authorization: `Bearer ${accessToken}`
			}
		});
		user = data;
	} catch (error) {
		log.error('profile_user_fetch_failed', { error });
		return {
			user: null
		};
	}

	return {
		user: plainOrNull(user)
	};
};

// static build: form actions need a server; removed
