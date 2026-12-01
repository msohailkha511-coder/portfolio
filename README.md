# Muhammad Sohail Khan Portfolio

The Node application serves the cinematic homepage, public pages and posts, the owner studio, and the inquiry inbox. The original seven-language portfolio is available at /classic. The root index.html also supports static hosting of that classic version.

## Run locally

Use Node.js 24 or newer. This project has no npm dependencies.

```powershell
$env:ADMIN_EMAIL = 'owner@example.com'
$env:ADMIN_PASSWORD = '<choose a unique password of at least 16 characters>'
npm start
```

Open http://127.0.0.1:3000 and visit /admin to sign in. In Studio, add pages, sections, menu links, posts, and projects. New entries default to drafts. Use Display order to control sorting. Attach a section to a page by entering the page slug. The homepage slug is home. Add a menu item to put a new page in the public navigation. Published projects and posts appear automatically on the homepage. The inquiry inbox displays the latest 100 submissions.

## Deploy the Node application

Use a Node host with a persistent disk and HTTPS. Configure these variables in the host dashboard:

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| HOST | 0.0.0.0 on a container host |
| PORT | Port expected by the host |
| PUBLIC_ORIGIN | Exact HTTPS origin, such as https://portfolio.example.com, without a trailing slash |
| ADMIN_EMAIL | Owner sign-in email |
| ADMIN_PASSWORD | Unique password of at least 16 characters |
| DATA_DIR | Mounted persistent directory, writable by the app |
| TRUST_PROXY | 1 only if a trusted reverse proxy appends the actual client IP to X-Forwarded-For and direct access to the server is blocked |

Start with npm start. Start one application instance per database. Back up SQLite through its backup API or stop the app before copying database files. Inquiries are available in Studio. Email notifications require a mail integration.

GitHub Pages can publish the classic static portfolio. It cannot run the Node application or its SQLite database.
