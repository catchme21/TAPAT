
## Automated checks and backup
- `tools\smoke-test.ps1` signs in as each role and confirms the server allows and refuses the right things (for example, a student cannot issue citations, the Dean cannot manage users). Run it after every change that touches access rules.
- `tools\backup.ps1` saves the database (`pg_dump`) and the `uploads` folder into `backups/`. Run it before the defense and on a schedule. To restore the database: copy the dump into the container and run `pg_restore -U tapat -d tapat_test --clean <file>`.

## Deployment notes
- Run the backend with `NODE_ENV=production`, a long random `JWT_SECRET`, `FRONTEND_URL` set to the exact address of the website, and `TRUST_PROXY=1` when it sits behind a hosting proxy.
- Build the frontend with `VITE_API_URL` set to the backend address, then serve the `dist` folder over HTTPS.
- The `uploads` folder must be on a persistent disk and be backed up with the database.
- Use a managed PostgreSQL or a Docker volume with scheduled backups, and a strong database password (the development one in `docker-compose.yml` is for local use only).
- For the defense, running everything on the presenter laptop (or on the school Wi-Fi with `npm run dev -- --host`) is enough. Change the seed passwords first.
