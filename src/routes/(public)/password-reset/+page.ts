import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import * as m from '$lib/paraglide/messages.js';
import { fail, type Actions } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { passwordResetRequestSchema } from '$lib/schemas/auth';
import { accountResetPasswordRequest } from '$lib/api/generated';
import { log } from '$lib/srv/logger';
import { buildSeo } from '$lib/seo';
import { resolveLang } from '$lib/seo/server';

export const load: PageLoad = ({ url, request = undefined as unknown as Request, locals = staticLocals }) => {
	const lang = resolveLang((request ?? staticRequest(url)));
	const seo = buildSeo({ kind: 'auth', url, lang, page: 'password-reset', tenant: locals.tenant });
	return { seo };
};

// static build: form actions need a server; removed
