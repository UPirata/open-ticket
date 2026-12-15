import * as m from '$lib/paraglide/messages.js';
import type { PageServerLoad, Actions } from './$types';
import { error, fail, redirect } from '@sveltejs/kit';
import {
	questionnaireGetSubmissionDetail,
	questionnaireEvaluateSubmission,
	questionnaireGetOrgQuestionnaire,
	questionnaireListSubmissions
} from '$lib/api/client';
import { log } from '$lib/server/logger';
import { loaderErrorStatus } from '$lib/server/load-errors';
import { backendMessage } from '$lib/utils/api-error-detail';

// How many siblings to load for Next/Previous navigation. Covers the vast
// majority of questionnaires; submissions beyond this window simply don't get
// neighbor links (the buttons disable at the edges of the loaded set).
const SIBLING_NAV_LIMIT = 100;

// static build: load moved to universal +page.ts

export const actions: Actions = {
	evaluate: async ({ request, params, locals, fetch }) => {
		const { id, submission_id } = params;

		// Ensure user is authenticated
		const user = locals.user;
		if (!user) {
			return fail(401, { error: m['serverErrors.common.unauthorized']() });
		}

		// Prepare headers with authentication
		const headers: HeadersInit = {
			Authorization: `Bearer ${user.accessToken}`
		};

		const formData = await request.formData();
		const status = formData.get('status') as string;
		const score = formData.get('score') as string | null;
		const comments = formData.get('comments') as string | null;
		const returnQuery = (formData.get('return_query') as string | null) ?? '';

		// Validate status
		if (!status || !['approved', 'rejected', 'pending review'].includes(status)) {
			return fail(400, { error: m['serverErrors.admin.invalidEvaluationStatus']() });
		}

		// Build evaluation payload
		const evaluationData: {
			status: 'approved' | 'rejected' | 'pending review';
			score?: number;
			comments?: string;
		} = {
			status: status as 'approved' | 'rejected' | 'pending review'
		};

		if (score) {
			const scoreNum = parseFloat(score);
			if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
				return fail(400, { error: m['serverErrors.admin.scoreOutOfRange']() });
			}
			evaluationData.score = scoreNum;
		}

		if (comments && comments.trim().length > 0) {
			evaluationData.comments = comments.trim();
		}

		// Submit evaluation
		const {
			data: result,
			error: evaluationError,
			response: evaluationResponse
		} = await questionnaireEvaluateSubmission({
			fetch,
			path: {
				org_questionnaire_id: id,
				submission_id
			},
			body: evaluationData,
			headers
		});

		if (evaluationError || !result) {
			log.error('submission_evaluation_failed', { id, submission_id, error: evaluationError });
			// The 400 is `ValidationErrorResponse | ErrorDetail` and an unknown
			// submission_id is now a declared 404 `{detail}` rather than an unhandled
			// 500 (backend #824) — both carry a usable sentence that the old blanket
			// "please try again" threw away. Probe the union, never read it raw.
			const status = evaluationResponse?.status;
			return fail(status && status >= 400 && status < 500 ? status : 500, {
				error: backendMessage(evaluationError) ?? m['serverErrors.admin.submitEvaluationFailed']()
			});
		}

		// Stay on this submission (preserving the list's filter/sort context) so the
		// reviewer can use the Next/Previous nav to move on after approving/rejecting.
		const suffix = returnQuery ? `?${returnQuery}` : '';
		throw redirect(
			303,
			`/org/${params.slug}/admin/questionnaires/${id}/submissions/${submission_id}${suffix}`
		);
	}
};
