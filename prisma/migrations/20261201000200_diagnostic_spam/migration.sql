ALTER TYPE "DiagnosticRequestStatus" ADD VALUE 'SPAM';
ALTER TYPE "DiagnosticRequestSource" ADD VALUE 'DIAGNOSTIC_FORM';
ALTER TYPE "AdminAuditEventType" ADD VALUE 'DIAGNOSTIC_SPAM_CLASSIFIED';
ALTER TYPE "AdminAuditEventType" ADD VALUE 'DIAGNOSTIC_SPAM_RESTORED';

ALTER TABLE "DiagnosticRequest" ADD COLUMN "intakeDigest" CHAR(64),
ADD COLUMN "spamReason" VARCHAR(32);

CREATE INDEX "DiagnosticRequest_intakeDigest_createdAt_idx"
ON "DiagnosticRequest"("intakeDigest", "createdAt");
