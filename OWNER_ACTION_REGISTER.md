# FANGER: current deployment prerequisites

## Architecture
Vercel `fanger-staging` is the designated frontend project. Supabase `fanger-staging` (`osbybpdzrvgzxzfvubad`) is the backend. The Highlightly secret is already present in Supabase Edge Function Secrets; never put it on Vercel or request it again.

## Required before staging or production deployment
- Independent qualified PostgreSQL/Supabase reviewer must review and approve the exact final migration hashes and authorization design. The previous review zip is stale; a fresh package is needed after files are finalized.
- Verify backup/PITR availability and recovery points; authorize an isolated restore target and execute a restore rehearsal and rollback verification, without modifying production.
- Review staging Auth, RLS, grants and Realtime. Anonymous sign-in is currently disabled; any change remains subject to the security gates.
- Browser Auth and Realtime tests must pass. The staging database is not yet populated and no Edge Function has been deployed.

## Source control
The workspace has no Git repository and no remote has been identified. The connected Vercel project has no linked repository. A repository must be identified/authorized and connected by a supported integration before a Git-based deployment. No secrets should enter source control.

## Fixture readiness
Provider team mappings, quota window and scheduling require verification and controlled provisioning. Provider final-whistle UTC is not documented: fail closed rather than infer. The fixture sync, cache and room lifecycle drafts are not approved or deployed.
