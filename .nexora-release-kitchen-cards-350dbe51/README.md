Nexora FoodCurt — compact kitchen queue cards

Base: bee86f396e25de08d4b050ec91a9a4ec7bd92f1f (main)
Fixed install destination: F:\Nexora foodcurt

Verify the ZIP SHA-256 against the published digest and extract into a new directory under the project. Stop the current development site with Ctrl+C in its terminal. Run Install.ps1 from the extracted directory, then Restart.ps1. Restart.ps1 uses the project's existing npm run dev workflow (embedded PostgreSQL, migration, seed, and worker); use Restart.ps1 -External only for a configured, running external database if you want to start just the website.

The installer verifies the baseline hashes of all three target files and the existing card stylesheet before replacing any file. Mismatches stop installation without overwriting local changes. Backups are stored in .nexora-ui-backup-bee86f3-kitchen-cards under the project. To roll back, stop the site and run Undo.ps1 from this same extracted directory. Undo refuses locally modified files. Install/undo do not invoke Git or access the database.

Sign in as a stall and open /kitchen. The compact cards reuse the manager board's responsive grid and action dialog. Search, notifications, polling, and the sound toggle are retained. Existing authorization, commands, and transitions are unchanged.

Suggested commit:
feat(kitchen): use compact ticket cards and icon actions
