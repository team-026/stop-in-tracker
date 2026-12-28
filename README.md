> **Dec 28, 2026:** `index.html` and `assets/` are now the redesigned SiteLine, a built React app. Do not run `build.py`: it makes the previous app and would overwrite this one.
> To go back to the previous app, restore `index.html`, `sw.js`, `version.json` and `manifest.webmanifest` from commit `4b33dba` and give `version.json` a newer number.
> `config.json` and `flow/intro.html` are still used when the app is packaged.

# SiteLine

Job-site stop-in tracker for sales reps. Live at https://team-026.github.io/stop-in-tracker/

- `index.html` is the whole app (Leaflet map, Mapbox tiles). It holds **no client data**.
- Each rep signs in; data lives in Supabase (`records` table) behind row-level security, so reps only see their own rows. People in the `managers` table can view everyone's data read-only.
- `supabase-setup.sql` creates the tables and security rules.
- `cloud_shim.js` is the sign-in and storage layer that is inlined into `index.html`.
