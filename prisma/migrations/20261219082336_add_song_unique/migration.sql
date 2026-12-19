-- CreateIndex
CREATE UNIQUE INDEX "Song_platform_sourceId_cycleId_key" ON "Song"("platform", "sourceId", "cycleId");

-- CreateIndex
CREATE UNIQUE INDEX "Song_normalizedTitle_cycleId_key" ON "Song"("normalizedTitle", "cycleId");
