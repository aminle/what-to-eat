
# OpenAI backend

The recipe assistant works in the browser by default. The optional Worker uses the OpenAI Responses API to turn natural-language questions into filters. The site still matches those filters against its own recipes.

## Deploy to Cloudflare Workers

Run these commands from this folder using a Cloudflare account with Workers enabled.

```sh
npx wrangler login
npx wrangler deploy
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put CHAT_ACCESS_CODE
```

Enter an OpenAI API key for a project with API billing available when Wrangler requests it. Use a separate random access code of at least 20 characters for your testers. Add both values as Worker **secrets** if you configure them in the Cloudflare dashboard. The API key stays on the Worker. The access code limits metered requests to people you give it to. A Cloudflare rate-limit binding also caps incoming requests per IP.

The Worker accepts requests from `https://aminle.github.io`. To use your own domain instead, update `ALLOWED_ORIGIN` in `wrangler.toml` before deploying. The only API route is `POST /interpret`.

Set `assistantEndpoint` in the site's `chat-config.js` to the Worker HTTPS URL ending in `/interpret`. Increment the cache version in `sw.js`, then deploy the site's updated files. In the **Ask** tab, open **OpenAI access** and enter the tester access code. The page remembers that code until it reloads. Other visitors can use browser recipe matching without a code.

## Check the integration

After setting the endpoint and secrets, open **Ask** and use the access code. Try “Aku ada ayam dan santan. Nak pedas.” The app should list matching dishes and the ingredients each one still needs. Try a follow-up such as “Can I make it in 20 minutes?” to verify it keeps the previous ingredients. An invalid code, network failure or provider rate limit should switch the reply to browser matching and show a status message.
