// Data loading is handled by +page.server.ts


// ---- static build: moved from +page.server.ts ----
import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { apiApiLegal } from '$lib/api';
import { buildSeo } from '$lib/seo';
import { resolveLang } from '$lib/seo/server';
import { error } from '@sveltejs/kit';
import { log } from '$lib/srv/logger';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ url, request = undefined as unknown as Request, fetch, locals = staticLocals }) => {
	const lang = resolveLang((request ?? staticRequest(url)));
	const seo = buildSeo({ kind: 'legal', url, lang, doc: 'privacy', tenant: locals.tenant });

	try {
		const legal = await apiApiLegal({ fetch });
		return {
			seo,
			privacyPolicy: legal.data?.privacy_policy ?? ''
		};
	} catch (err) {
		log.error('privacy_policy_load_failed', { error: err });
		throw error(500, m['serverErrors.public.loadPrivacyPolicyFailed']());
	}
};
