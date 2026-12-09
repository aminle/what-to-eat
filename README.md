
# What to Eat?

A mobile-friendly Malaysian food app built from the What to Eat? SwiftUI project. The web version runs with plain HTML, CSS and JavaScript.

- **Discover** lets you browse and search 16 recipes.
- **Ingredients** matches ingredients to recipes, lists what is missing and reads text from food-label photos with Tesseract.js. The scanner processes the photo in your browser and downloads its recognition engine on first use.
- **Ask** accepts recipe and place-search questions in English, Malay or both. Ask for a dish and town, such as “nasi lemak area Sungai Petani,” to open nearby results in Google Maps. Try “I have ayam and santan. Nak pedas.” It uses the recipe catalogue for ingredients and estimated cooking times. Browser matching works by default. AI mode uses Cloudflare Workers AI and can run within the Workers Free daily allocation. See the [backend setup](./backend/README.md).
- **Nearby** prepares Google Maps searches by town or current location. The results and directions open in Google Maps.
- **History** saves dated meals and deletions in the browser on your device.

## Run locally

From this folder, run a local server with Python.

    python -m http.server 8080

Open http://localhost:8080/. The app expects a local server or HTTPS hosting.

## Publish on GitHub Pages

Upload this folder's contents to the repository root. In **Settings → Pages**, choose **Deploy from a branch**, select the default branch and **/ (root)**, then save. Use the published HTTPS link that appears on the Pages settings screen.

On iPhone, open the site in Safari and use **Share → Add to Home Screen**. The app caches its main screens and recipes after your first online visit. The Maps searches and a first-time scanner download need a connection.
