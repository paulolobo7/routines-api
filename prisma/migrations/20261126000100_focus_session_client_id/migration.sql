BEGIN;
ALTER TABLE "focus_session" ADD COLUMN "clientSessionId" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "focus_session" ALTER COLUMN "clientSessionId" DROP DEFAULT;
CREATE UNIQUE INDEX "focus_session_userId_clientSessionId_key" ON "focus_session" ("userId", "clientSessionId");
CREATE INDEX "focus_session_userId_completedAt_type_idx" ON "focus_session" ("userId", "completedAt", "type");
COMMIT;
