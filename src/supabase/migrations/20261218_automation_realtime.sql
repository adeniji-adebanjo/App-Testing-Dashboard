-- ======================================================================================
-- MIGRATION: Live push for automated runs (Supabase Realtime Broadcast)
-- ======================================================================================
-- The QA Hub pushes run updates and live per-test progress on private Realtime
-- channels named "automation:<projectId>" (src/lib/realtime.ts). Only the server
-- sends, with the service role, which bypasses these policies. This policy lets
-- signed-in users receive them, the same people who can see runs in the hub
-- (see 20261006_lock_down_rls.sql). Guests and the anon key receive nothing.
--
-- Run in the Supabase SQL editor. Safe to re-run.
-- Also check: Project Settings → Realtime → "Allow public access" can stay off;
-- these channels are private.

DROP POLICY IF EXISTS "Authenticated receive automation updates" ON realtime.messages;

CREATE POLICY "Authenticated receive automation updates"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    realtime.messages.extension = 'broadcast'
    AND realtime.topic() LIKE 'automation:%'
  );
