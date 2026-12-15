import { staticCookies, staticLocals, staticRequest, staticSetHeaders, staticEvent } from '$lib/static-shim';
import { loadOrgPage } from '$lib/srv/org-page';
import type { PageLoad } from './$types';

export const load: PageLoad = (event) => loadOrgPage(staticEvent(event), staticEvent(event).params.slug);
