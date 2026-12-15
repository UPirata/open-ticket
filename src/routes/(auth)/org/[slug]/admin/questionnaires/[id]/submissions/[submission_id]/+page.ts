import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import type { PageLoad, Actions } from './$types';
import { error, fail, redirect } from '@sveltejs/kit';
import {
	questionnaireGetSubmissionDetail,
	questionnaireEvaluateSubmission,
	questionnaireGetOrgQuestionnaire,
	questionnaireListSubmissions
} from '$lib/api/client';
import { log } from '$lib/srv/logger';
import { loaderErrorStatus } from '$lib/srv/load-errors';
import { backendMessage } from '$lib/utils/api-error-detail';

// How many siblings to load for Next/Previous navigation. Covers the vast
// majority of questionnaires; submissions beyond this window simply don't get
// neighbor links (the buttons disable at the edges of the loaded set).
const SIBLING_NAV_LIMIT = 100;

export const load: PageLoad = async ({ params, url, locals = staticLocals, fetch }) => {
	const { slug, id, submission_id } = params;

	// Ensure user is authenticated
	const user = locals.user;
	if (!user) {
		throw error(401, m['serverErrors.common.unauthorized']());
	}

	// Prepare headers with authentication
	const headers: HeadersInit = {
		Authorization: `Bearer ${user.accessToken}`
	};

	// Carry the list's filter/sort context so Next/Previous walks the same
	// ordered, filtered set the reviewer was looking at.
	const search = url.searchParams.get('search') || undefined;
	const evaluationStatus = url.searchParams.get('evaluation_status') || undefined;
	const orderBy = (url.searchParams.get('order_by') || '-submitted_at') as
		'submitted_at' | '-submitted_at';

	// Fetch submission detail, org questionnaire, and the sibling list in parallel
	const [submissionResult, questionnaireResult, siblingsResult] = await Promise.all([
		questionnaireGetSubmissionDetail({
			fetch,
			path: { org_questionnaire_id: id, submission_id },
			headers
		}),
		questionnaireGetOrgQuestionnaire({
			fetch,
			path: { org_questionnaire_id: id },
			headers
		}),
		questionnaireListSubmissions({
			fetch,
			path: { org_questionnaire_id: id },
			query: {
				page: 1,
				page_size: SIBLING_NAV_LIMIT,
				search,
				evaluation_status: evaluationStatus,
				order_by: orderBy
			},
			headers
		})
	]);

	if (submissionResult.error || !submissionResult.data) {
		const backendStatus = submissionResult.response?.status;
		log.error('submission_detail_load_failed', {
			id,
			submission_id,
			status: backendStatus,
			error: submissionResult.error
		});
		const status = loaderErrorStatus(backendStatus);
		throw error(
			status,
			status === 404
				? m['serverErrors.admin.submissionNotFound']()
				: m['serverErrors.admin.loadSubmissionFailed']()
		);
	}

	// Compute Previous/Next neighbors within the loaded, filtered, ordered set.
	let siblings = siblingsResult.data?.results ?? [];
	let totalSiblings = siblingsResult.data?.count ?? siblings.length;
	let currentIndex = siblings.findIndex((s) => s.id === submission_id);

	// Edge case: after evaluating, this submission's status may no longer match the
	// active evaluation_status filter, dropping it out of the filtered set. Fall back
	// to an unfiltered (search + order_by) list so Next/Previous keeps working.
	if (currentIndex === -1 && evaluationStatus) {
		const fallback = await questionnaireListSubmissions({
			fetch,
			path: { org_questionnaire_id: id },
			query: { page: 1, page_size: SIBLING_NAV_LIMIT, search, order_by: orderBy },
			headers
		});
		if (fallback.data?.results) {
			siblings = fallback.data.results;
			totalSiblings = fallback.data.count ?? siblings.length;
			currentIndex = siblings.findIndex((s) => s.id === submission_id);
		}
	}

	const previousId = currentIndex > 0 ? siblings[currentIndex - 1].id : null;
	const nextId =
		currentIndex >= 0 && currentIndex < siblings.length - 1 ? siblings[currentIndex + 1].id : null;

	// Preserve the filter/sort query string on neighbor and back links.
	const contextQuery = url.searchParams.toString();

	return {
		submission: submissionResult.data,
		organizationSlug: slug,
		questionnaireId: id,
		requiresEvaluation: questionnaireResult.data?.requires_evaluation ?? true,
		navigation: {
			previousId,
			nextId,
			// 1-based position; null when the submission falls outside the loaded window
			position: currentIndex >= 0 ? currentIndex + 1 : null,
			total: totalSiblings,
			contextQuery
		}
	};
};

// static build: form actions need a server; removed
