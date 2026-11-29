# Muhammad Sohail Khan, Portfolio

A single-file portfolio website (HTML, CSS and JavaScript, no build step) in English, Urdu, Arabic, French, Italian, German and Spanish.

## Publish on GitHub Pages

1. Create a new repository on GitHub (for example `portfolio`).
2. Upload `index.html`, `.nojekyll` and `README.md` to the repository root.
3. Open **Settings > Pages**, set **Source** to **Deploy from a branch**, choose the `main` branch and the `/ (root)` folder, then save.
4. After a minute your site is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

To use your own domain, add it under **Settings > Pages > Custom domain** and follow GitHub's DNS instructions.

## Edit your details

Open `index.html` and search for `var CONFIG`. It holds:

- `EMAIL`, `WA` and `WA_SHOW`: contact email and WhatsApp number (digits only with country code in `WA`).
- `SOCIAL`: add your profile address in each `url` field and the icon becomes a link. Empty ones stay plain icons.
- `FIVERR_URL`: your Fiverr profile address, which shows a "See my Fiverr reviews" button.
- `BOOKING_URL`: a Calendly or Google Calendar link, which shows an "Open my booking calendar" button.
- `PROJECTS`: your case studies, as `{ title, tag, desc, result, url }`.
- `REVIEWS`: real client reviews, as `{ quote, name }`.

Translations are in the `TR` and `UR` objects further down the same script.
