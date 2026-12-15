import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import type { PageLoad } from './$types';
import { buildSeo } from '$lib/seo';
import { resolveLang } from '$lib/seo/server';
import { getDemoBookingUrl } from '$lib/srv/features';
import { loadOrgPage } from '$lib/srv/org-page';

/**
 * `/` is the platform landing page, except on a tenant host (#1056) where it
 * is the tenant organization's page rendered at the root URL.
 */
export const load: PageLoad = async (event) => {
	const { tenant } = staticEvent(event).locals;
	if (tenant) {
		return { kind: 'org' as const, ...(await loadOrgPage(staticEvent(event), tenant.slug)) };
	}

	const lang = resolveLang(staticEvent(event).request);
	const seo = buildSeo({ kind: 'home', url: staticEvent(event).url, lang });
	const demoBookingUrl = await getDemoBookingUrl(staticEvent(event).fetch);
	return { kind: 'landing' as const, seo, demoBookingUrl };
};
