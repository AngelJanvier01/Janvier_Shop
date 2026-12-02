CREATE TABLE "ForensicIncident" (
    "id" TEXT NOT NULL,
    "service" VARCHAR(64) NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "recoveredAt" TIMESTAMP(3),
    "severity" VARCHAR(16) NOT NULL DEFAULT 'WARNING',
    "diagnosis" VARCHAR(40) NOT NULL DEFAULT 'UNKNOWN_CAUSE',
    "certainty" VARCHAR(16) NOT NULL DEFAULT 'UNKNOWN',
    "diagnosisDueAt" TIMESTAMP(3),
    "diagnosedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" VARCHAR(191),
    "reviewNote" VARCHAR(2000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ForensicIncident_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ForensicEvent" (
    "id" CHAR(64) NOT NULL,
    "incidentId" TEXT,
    "service" VARCHAR(64) NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "source" VARCHAR(16) NOT NULL,
    "containerId" CHAR(64),
    "observedAt" TIMESTAMP(3) NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ForensicEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ForensicDelivery" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "state" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    "dedupeKey" VARCHAR(190) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ForensicDelivery_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ForensicIncident_service_openedAt_idx" ON "ForensicIncident"("service", "openedAt");
CREATE INDEX "ForensicIncident_recoveredAt_openedAt_idx" ON "ForensicIncident"("recoveredAt", "openedAt");
CREATE INDEX "ForensicIncident_diagnosisDueAt_idx" ON "ForensicIncident"("diagnosisDueAt");
CREATE UNIQUE INDEX "ForensicIncident_one_active_service" ON "ForensicIncident"("service") WHERE "recoveredAt" IS NULL;
CREATE INDEX "ForensicEvent_service_observedAt_idx" ON "ForensicEvent"("service", "observedAt");
CREATE INDEX "ForensicEvent_incidentId_observedAt_idx" ON "ForensicEvent"("incidentId", "observedAt");
CREATE UNIQUE INDEX "ForensicDelivery_dedupeKey_key" ON "ForensicDelivery"("dedupeKey");
CREATE UNIQUE INDEX "ForensicDelivery_incidentId_kind_key" ON "ForensicDelivery"("incidentId", "kind");
CREATE INDEX "ForensicDelivery_state_createdAt_idx" ON "ForensicDelivery"("state", "createdAt");
ALTER TABLE "ForensicEvent" ADD CONSTRAINT "ForensicEvent_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "ForensicIncident"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ForensicDelivery" ADD CONSTRAINT "ForensicDelivery_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "ForensicIncident"("id") ON DELETE CASCADE ON UPDATE CASCADE;
