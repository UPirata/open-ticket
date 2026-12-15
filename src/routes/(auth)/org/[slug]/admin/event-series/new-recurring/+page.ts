import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import type { PageLoad } from './$types';
import { error } from '@sveltejs/kit';
import type { CitySchema } from '$lib/api/generated/types.gen';
import { userpreferencesGetGeneralPreferences, questionnaireListOrgQuestionnaires } from '$lib/api';
import { log } from '$lib/srv/logger';

export const load: PageLoad = async ({ parent, locals = staticLocals, fetch }) => {
	const { organization, canCreateEvent } = await parent();
	const user = locals.user;

	if (!user) {
		throw error(401, m['serverErrors.admin.loginRequiredCreateRecurring']());
	}

	if (!canCreateEvent) {
		throw error(403, m['serverErrors.admin.permissionCreateEvents']());
	}

	const headers: HeadersInit = {
		Authorization: `Bearer ${user.accessToken}`
	};

	let userCity: CitySchema | null = null;
	try {
		const preferencesResponse = await userpreferencesGetGeneralPreferences({
			fetch,
			headers
		});
		userCity = preferencesResponse.data?.city || null;
	} catch (err) {
		log.debug('user_preferences_load_failed', { error: err });
	}

	const questionnaires = [];
	try {
		const questionnairesResponse = await questionnaireListOrgQuestionnaires({
			query: { organization_id: organization.id },
			fetch,
			headers
		});
		if (questionnairesResponse.data && 'results' in questionnairesResponse.data) {
			const orgQuestionnaires = questionnairesResponse.data.results.filter((q) => {
				if (typeof q === 'object' && q !== null && 'organization' in q) {
					const org = q.organization as { id?: string } | null | undefined;
					return org?.id === organization.id;
				}
				return false;
			});
			questionnaires.push(...orgQuestionnaires);
		}
	} catch (err) {
		log.debug('questionnaires_load_failed', { error: err });
	}

	return {
		userCity,
		orgCity: organization.city || null,
		questionnaires
	};
};
