/**
 * Cloudflare Worker entry point for IFK-Links.
 * Serves static assets from Vite's built output and supports client-side routing fallback.
 */

export interface Env {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: any): Promise<Response> {
    const url = new URL(request.url);

    // Call the ASSETS binding to retrieve static files (JS, CSS, images) from the build
    let response = await env.ASSETS.fetch(request);

    // If the file is not found (status 404) and is not a request for a file (like an image or .js),
    // serve index.html to allow client-side Routing (e.g., matching /s/:id)
    if (response.status === 404 && !url.pathname.includes('.')) {
      const indexReq = new Request(new URL('/index.html', request.url), request);
      response = await env.ASSETS.fetch(indexReq);
    }

    return response;
  }
};
