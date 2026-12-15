// Static GitHub Pages build: server loads were moved to universal loads that run
// in the browser. There are no request cookies or server locals there, so the
// loads run as an anonymous visitor.
export const staticCookies = {
	get: (_name: string): string | undefined => undefined,
	getAll: (): { name: string; value: string }[] => [],
	set: (..._args: unknown[]) => {},
	delete: (..._args: unknown[]) => {},
	serialize: (..._args: unknown[]) => ''
} as any;

export const staticLocals = { user: null, tenant: null } as any;

export const staticRequest = (url: URL): Request =>
	new Request(url, {
		headers: {
			'accept-language': typeof navigator !== 'undefined' ? navigator.language : 'en'
		}
	});

export const staticSetHeaders = (_headers: Record<string, string>): void => {};

export function staticEvent<T extends { url: URL }>(event: T): T {
	return new Proxy(event, {
		get(target, prop, receiver) {
			if (prop === 'cookies') return staticCookies;
			if (prop === 'locals') return staticLocals;
			if (prop === 'request') return staticRequest(target.url);
			if (prop === 'setHeaders') return staticSetHeaders;
			return Reflect.get(target, prop, receiver);
		}
	});
}
