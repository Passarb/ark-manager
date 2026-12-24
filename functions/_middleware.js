const APP_HOST = 'arkmanager.app';
const INFO_HOST = 'myarkmanager.com';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();

  // Redirect app aliases to https://arkmanager.app
  if (host === 'www.arkmanager.app' || host === 'ark.passaro.us') {
    url.protocol = 'https:';
    url.hostname = APP_HOST;
    return Response.redirect(url.toString(), 301);
  }

  // Redirect www.myarkmanager.com -> https://myarkmanager.com
  if (host === 'www.myarkmanager.com') {
    url.protocol = 'https:';
    url.hostname = INFO_HOST;
    return Response.redirect(url.toString(), 301);
  }

  // Serve the info/landing page on myarkmanager.com
  if (host === INFO_HOST) {
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const landingUrl = new URL('/landing.html', url.origin);
      return context.env.ASSETS.fetch(new Request(landingUrl, context.request));
    }
    // Keep /icons/, /manifest.webmanifest, /og-*.png etc. working; redirect /api or app paths to arkmanager.app
    if (url.pathname.startsWith('/api/')) {
      url.protocol = 'https:';
      url.hostname = APP_HOST;
      return Response.redirect(url.toString(), 301);
    }
  }

  return context.next();
}
