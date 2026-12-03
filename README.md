# Stop-In Tracker

Job-site stop-in tracker for sales reps. Live at https://9p26vwywfz-glitch.github.io/stop-in-tracker/

- `index.html` is the whole app (Leaflet map, Mapbox tiles). It holds **no client data**.
- Each rep signs in; data lives in Supabase (`records` table) behind row-level security, so reps only see their own rows. People in the `managers` table can view everyone's data read-only.
- `supabase-setup.sql` creates the tables and security rules.
- `cloud_shim.js` is the sign-in and storage layer that is inlined into `index.html`.
