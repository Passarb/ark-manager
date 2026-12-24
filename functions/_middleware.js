const CANONICAL_HOST = 'arkmanager.app';
const REDIRECT_HOSTS = new Set([
  'www.arkmanager.app',
  'myarkmanager.com',
  'www.myarkmanager.com',
  'ark.passaro.us',
]);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (REDIRECT_HOSTS.has(url.hostname.toLowerCase())) {
    url.protocol = 'https:';
    url.hostname = CANONICAL_HOST;
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
