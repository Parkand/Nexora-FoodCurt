Nexora FoodCurt — customer order tracking

Base: e3f1c242b08b906922d1c663053bf3cda617715c
Install destination: F:\Nexora foodcurt (fixed)

1. Download the ZIP into the project directory. Verify its SHA-256 against the separately published checksum before extraction.
2. Stop the current development server with Ctrl+C in its own terminal. Extract the archive into a new subdirectory of the project.
3. Run Install.ps1 from the extracted directory. It checks the exact baseline hashes before replacing any file, and backs up the three original files under .nexora-ui-backup-e3f1c24-customer-track. If target hashes differ, no files are replaced.
4. Run Restart.ps1 to start the existing local demo stack. This project command starts embedded PostgreSQL, runs the project's normal migration and seed, and starts the worker and site. For an already configured and running external database, use Restart.ps1 -External instead; it starts only the web process.
5. Sign in as a customer and open /tracking. A courier assignment alone does not activate the shipping stage. The courier's collect action does.

To roll back: stop the server, run Undo.ps1 from the extracted directory, then start it again. Undo preserves the backup and refuses to overwrite files with unrecognized hashes. Install/Undo do not invoke Git, start the site, or access the database.

Suggested commit:
feat(tracking): add a three-step customer order tracker
