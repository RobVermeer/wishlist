-- CreateTable
CREATE TABLE "DrawExclusion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "participantId" TEXT NOT NULL,
    "otherId" TEXT NOT NULL,
    CONSTRAINT "DrawExclusion_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "DrawParticipant" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DrawExclusion_otherId_fkey" FOREIGN KEY ("otherId") REFERENCES "DrawParticipant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DrawExclusion_otherId_idx" ON "DrawExclusion"("otherId");

-- CreateIndex
CREATE UNIQUE INDEX "DrawExclusion_participantId_otherId_key" ON "DrawExclusion"("participantId", "otherId");

