import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { z } from 'zod';
import { fail, type Actions, error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import {
	organizationadmincoreUpdateOrganization,
	questionnaireListOrgQuestionnaires
} from '$lib/api/generated';
import type {
	OrganizationEditSchema,
	OrganizationQuestionnaireInListSchema,
	Visibility
} from '$lib/api/generated/types.gen';
import { parseOrgVisibilityBelowLiveEvents } from '$lib/utils/org-visibility-error';
import { orgVisibilityBelowLiveEventsMessage } from '$lib/utils/org-visibility-copy';
import { extractErrorMessage } from '$lib/utils/errors';
import { log } from '$lib/srv/logger';
import { resolve } from '$app/paths';
import { loadSetupCounts } from '$lib/srv/org-setup';
import { loadOrgWarningCounts } from '$lib/srv/org-warning-counts';
import { buildSetupProgress } from '$lib/utils/org-setup-progress';

/**
 * Load organization data for the settings page
 * The organization is fetched by the parent layout, so we just
 * pass it through with proper typing
 */
export const load: PageLoad = async ({ parent, cookies = staticCookies, fetch, url }) => {
	const { organization, isOwner } = await parent();

	if (!organization) {
		throw error(404, m['serverErrors.common.organizationNotFound']());
	}

	// Options for the default-membership-questionnaire picker. Value = the
	// OrganizationQuestionnaire id (the FK target of
	// default_membership_questionnaire), label = questionnaire name. The list
	// endpoint has no type filter — filter to MEMBERSHIP client-side.
	const accessToken = cookies.get('access_token');

	const loadQuestionnaires = async (
		token: string
	): Promise<OrganizationQuestionnaireInListSchema[]> => {
		const res = await questionnaireListOrgQuestionnaires({
			fetch,
			query: { organization_id: organization.id, page_size: 100 },
			headers: { Authorization: `Bearer ${token}` }
		});
		if (res.error) {
			// Non-fatal: the rest of the settings form is still usable, so degrade to an
			// empty picker rather than failing the page — but don't lose the cause.
			log.error('org_settings_questionnaires_list_failed', {
				slug: organization.slug,
				error: res.error
			});
		}
		return (res.data?.results ?? []).filter((q) => q.questionnaire_type === 'membership');
	};

	// Counts for the visibility warning (A1) load in parallel with the picker options.
	// `null` = no token or the call failed: the page then shows no A1 warning.
	const [membershipQuestionnaires, warningCounts] = accessToken
		? await Promise.all([
				loadQuestionnaires(accessToken),
				loadOrgWarningCounts({ orgId: organization.id, accessToken, fetch })
			])
		: [[] as OrganizationQuestionnaireInListSchema[], null];

	// Only when an owner is returning from Stripe: offer a way back to the launchpad
	// while setup is incomplete. Skipped otherwise to avoid four extra API calls.
	let continueSetupHref: string | null = null;
	if (isOwner && accessToken && url.searchParams.get('stripe_success') === 'true') {
		const counts = await loadSetupCounts({ orgId: organization.id, accessToken, fetch });
		if (!buildSetupProgress(organization, counts).allDone) {
			continueSetupHref = resolve('/(auth)/org/[slug]/admin/welcome', { slug: organization.slug });
		}
	}

	return {
		organization,
		membershipQuestionnaires,
		warningCounts,
		continueSetupHref
	};
};

/**
 * Form actions for updating organization settings
 */
// static build: form actions need a server; removed
