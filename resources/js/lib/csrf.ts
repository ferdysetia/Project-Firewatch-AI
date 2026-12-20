export function getCsrfHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};

    const xsrfMatch = document.cookie.split('; ').find((row) => row.startsWith('XSRF-TOKEN='));

    if (xsrfMatch) {
        headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrfMatch.split('=')[1] ?? '');
    }

    const metaToken = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.getAttribute('content');

    if (metaToken) {
        headers['X-CSRF-TOKEN'] = metaToken;
    }

    return headers;
}
