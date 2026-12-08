# Supabase backend

This folder contains the **optional self-hosted-free backend** for the personal
launcher: Postgres schema, RLS, Edge Functions and Storage configuration.

Read [`../docs/SUPABASE.md`](../docs/SUPABASE.md) for setup, deployment, free-tier
limits, the API contract and security notes.

The app never receives the service-role key. All writes go through the Edge
Functions; authenticated clients only get read policies. No local paths,
executables or launch arguments are stored in Supabase.
