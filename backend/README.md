# Cloudflare Workers AI backend

Ask works with browser recipe matching by default. In AI mode, a Cloudflare Worker uses Meta Llama 3.3 to turn Malay and English questions into filters. The app finds matches in its own recipe catalogue.

## Deploy

Use a Cloudflare account on Workers Free and run these commands from this folder.

```sh
npx wrangler login
npx wrangler deploy
npx wrangler secret put CHAT_ACCESS_CODE
```

Use a random access code of at least 20 characters. The `AI` binding connects the Worker directly to Cloudflare Workers AI. The `CHAT_LIMIT` binding limits requests per IP. Workers Free includes a [daily AI allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/). When it runs out, the app falls back to browser matching.

The Worker accepts requests from `https://aminle.github.io`. For a different deployment, update `ALLOWED_ORIGIN` in `wrangler.toml` and the HTTPS `/interpret` endpoint in the site's `chat-config.js`. Increment the cache version in `sw.js` when changing the endpoint.

## Verify

Open **Ask → AI access**, enter the tester access code and click **Enable**. Try “Ada ayam dan santan. Nak something with a bit of kick.” A reply processed by the model is labelled **Cloudflare AI**. The code persists until the page reloads. Browser matching remains available to visitors without a code.
