import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { error, fail, redirect, isHttpError, type Actions } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import {
	eventadmininvitationrequestsListInvitationRequests,
	eventadmininvitationrequestsApproveInvitationRequest,
	eventadmininvitationrequestsRejectInvitationRequest,
	eventadmininvitationsListInvitations,
	eventadmininvitationsListPendingInvitations,
	eventadmininvitationsCreateInvitations,
	eventadmininvitationsDeleteInvitationEndpoint,
	eventpublicdetailsGetEvent,
	eventadminticketsListTicketTiers
} from '$lib/api/generated/sdk.gen';
import { loginRedirectPath } from '$lib/srv/auth-guard';
import type {
	EventInvitationListSchema,
	EventInvitationRequestInternalSchema,
	InvitationRequestStatus,
	PendingEventInvitationListSchema,
	TicketTierDetailSchema
} from '$lib/api/generated/types.gen';
import { extractErrorMessage } from '$lib/utils/errors';
import { backendMessage } from '$lib/utils/api-error-detail';
import { log } from '$lib/srv/logger';
import * as m from '$lib/paraglide/messages.js';
import { computePagination, defaultPagination } from './pagination';
import { parseInvitationOptions } from './invitation-form';

/**
 * Load invitation requests AND invitations for this event
 */
export const load: PageLoad = async ({ parent, params, url, cookies = staticCookies, fetch }) => {
	const { organization } = await parent();
	const accessToken = cookies.get('access_token');

	if (!accessToken) {
		throw redirect(302, loginRedirectPath(url));
	}

	// Load event to verify ownership
	let event;
	try {
		const eventResponse = await eventpublicdetailsGetEvent({
			fetch,
			path: { event_id: params.event_id },
			headers: {
				Authorization: `Bearer ${accessToken}`
			}
		});

		if (!eventResponse.data) {
			throw error(404, m['serverErrors.common.eventNotFound']());
		}

		event = eventResponse.data;
	} catch (err) {
		if (isHttpError(err)) throw err;
		// Unexpected failures (network, 5xx) are not a missing event — don't mask
		// outages as 404.
		log.error('event_load_failed', { error: err, eventId: params.event_id });
		throw error(500, m['serverErrors.common.loadEventFailed']());
	}

	// Verify event belongs to this organization
	if (event.organization?.slug !== organization.slug) {
		throw error(403, m['serverErrors.common.eventWrongOrganization']());
	}

	// Get query parameters. `status` is untrusted external input, so narrow it
	// against the allowed invitation-request statuses; anything else falls back
	// to undefined = "all statuses".
	const activeTab = url.searchParams.get('tab') || 'requests';
	const INVITATION_REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;
	const rawStatus = url.searchParams.get('status') || undefined;
	const status: InvitationRequestStatus | undefined = INVITATION_REQUEST_STATUSES.find(
		(s) => s === rawStatus
	);
	const search = url.searchParams.get('search') || undefined;
	const page = parseInt(url.searchParams.get('page') || '1', 10);
	const pageSize = parseInt(url.searchParams.get('page_size') || '20', 10);

	const headers = {
		Authorization: `Bearer ${accessToken}`
	};

	// Load invitation requests
	let invitationRequests: EventInvitationRequestInternalSchema[] = [];
	let requestsPagination = defaultPagination();

	try {
		const response = await eventadmininvitationrequestsListInvitationRequests({
			fetch,
			path: { event_id: params.event_id },
			query: {
				status,
				search,
				page: activeTab === 'requests' ? page : 1,
				page_size: activeTab === 'requests' ? pageSize : 20
			},
			headers
		});

		if (response.data) {
			invitationRequests = response.data.results || [];
			const totalCount = response.data.count || 0;
			requestsPagination = computePagination(activeTab === 'requests', page, pageSize, totalCount);
		}
	} catch (err) {
		log.error('invitation_requests_load_failed', { error: err, eventId: params.event_id });
	}

	// Load registered invitations
	let registeredInvitations: EventInvitationListSchema[] = [];
	let registeredPagination = defaultPagination();

	try {
		const response = await eventadmininvitationsListInvitations({
			fetch,
			path: { event_id: params.event_id },
			query: {
				search,
				page: activeTab === 'invitations' ? page : 1,
				page_size: activeTab === 'invitations' ? pageSize : 20
			},
			headers
		});

		if (response.data) {
			registeredInvitations = response.data.results || [];
			const totalCount = response.data.count || 0;
			registeredPagination = computePagination(
				activeTab === 'invitations',
				page,
				pageSize,
				totalCount
			);
		}
	} catch (err) {
		log.error('registered_invitations_load_failed', { error: err, eventId: params.event_id });
	}

	// Load pending invitations
	let pendingInvitations: PendingEventInvitationListSchema[] = [];
	let pendingPagination = defaultPagination();

	try {
		const response = await eventadmininvitationsListPendingInvitations({
			fetch,
			path: { event_id: params.event_id },
			query: {
				search,
				page: activeTab === 'invitations' ? page : 1,
				page_size: activeTab === 'invitations' ? pageSize : 20
			},
			headers
		});

		if (response.data) {
			pendingInvitations = response.data.results || [];
			const totalCount = response.data.count || 0;
			pendingPagination = computePagination(
				activeTab === 'invitations',
				page,
				pageSize,
				totalCount
			);
		}
	} catch (err) {
		log.error('pending_invitations_load_failed', { error: err, eventId: params.event_id });
	}

	// Load ticket tiers for tier selection in invitation forms
	let ticketTiers: TicketTierDetailSchema[] = [];
	try {
		const tierResponse = await eventadminticketsListTicketTiers({
			fetch,
			path: { event_id: params.event_id },
			query: { page_size: 100 },
			headers
		});
		ticketTiers = tierResponse.data?.results || [];
	} catch {
		/* non-critical */
	}

	return {
		organization,
		event,
		activeTab,
		invitationRequests,
		requestsPagination,
		registeredInvitations,
		registeredPagination,
		pendingInvitations,
		pendingPagination,
		ticketTiers,
		filters: {
			status,
			search
		}
	};
};

/**
 * Form actions
 */
// static build: form actions need a server; removed
