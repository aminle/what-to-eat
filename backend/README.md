# Cloudflare Workers AI backend

Ask uses Meta Llama 3.3 through Cloudflare Workers AI to turn Malay and English questions into filters. The app matches those filters against its own recipe catalogue. Direct map searches and fallback recipe matching run in the browser.

## Deploy

Use a Cloudflare account on Workers Free. From this folder run:

```sh
npx wrangler login
npx wrangler deploy
```

The `AI` binding uses Cloudflare Workers AI. The `CHAT_LIMIT` binding limits each client's IP at the serving Cloudflare location. The Workers Free [daily AI allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/) caps inference usage. The app falls back to browser matching when the model is unavailable.

The public `POST /interpret` route accepts short JSON requests. The website origin is `https://aminle.github.io`. For a different deployment, update `ALLOWED_ORIGIN` in `wrangler.toml` and the HTTPS `/interpret` endpoint in the site's `chat-config.js`. Increment the cache version in `sw.js` when changing the endpoint.

## Verify

Open **Ask** and send “Aku ada ayam dan santan. Nak lauk pedas.” A reply processed by the model is labelled **Cloudflare AI**. Check a location question such as “nasi lemak area Sungai Petani” to verify the direct Maps route.
