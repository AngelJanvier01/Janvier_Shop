CREATE TABLE "ForensicPressure" (
    "service" VARCHAR(64) NOT NULL,
    "level" VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    "candidate" VARCHAR(16),
    "count" INTEGER NOT NULL DEFAULT 0,
    "containerId" CHAR(64),
    "observedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ForensicPressure_pkey" PRIMARY KEY ("service")
);
