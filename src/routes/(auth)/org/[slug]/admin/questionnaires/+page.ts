import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { questionnaireListOrgQuestionnaires } from '$lib/api/generated/sdk.gen';
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { extractErrorMessage } from '$lib/utils/errors';
import { log } from '$lib/srv/logger';

export const load: PageLoad = async ({ locals = staticLocals, parent, fetch }) => {
	const user = locals.user;
	if (!user) {
		throw error(401, m['serverErrors.common.unauthorized']());
	}

	// Get organization from parent layout
	const { organization } = await parent();

	// Fetch questionnaires filtered by this organization
	const response = await questionnaireListOrgQuestionnaires({
		fetch,
		query: {
			organization_id: organization.id
		},
		headers: { Authorization: `Bearer ${user.accessToken}` }
	});

	if (response.error) {
		log.error('questionnaires_list_failed', { error: response.error });
		const errorMessage = extractErrorMessage(
			response.error,
			m['serverErrors.admin.loadQuestionnairesFailed']()
		);
		throw error(500, errorMessage);
	}

	return {
		questionnaires: response.data?.results || []
	};
};
