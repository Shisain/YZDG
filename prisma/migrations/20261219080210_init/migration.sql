-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "deviceId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Song" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "artist" TEXT,
    "coverUrl" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "cycleId" TEXT NOT NULL,
    "normalizedTitle" TEXT NOT NULL,
    CONSTRAINT "Song_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Vote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "songId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "cycleId" TEXT NOT NULL,
    CONSTRAINT "Vote_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_deviceId_key" ON "User"("deviceId");

-- CreateIndex
CREATE INDEX "Song_expiresAt_idx" ON "Song"("expiresAt");

-- CreateIndex
CREATE INDEX "Song_platform_sourceId_idx" ON "Song"("platform", "sourceId");

-- CreateIndex
CREATE INDEX "Song_normalizedTitle_idx" ON "Song"("normalizedTitle");

-- CreateIndex
CREATE INDEX "Song_createdByUserId_expiresAt_idx" ON "Song"("createdByUserId", "expiresAt");

-- CreateIndex
CREATE INDEX "Vote_songId_expiresAt_idx" ON "Vote"("songId", "expiresAt");

-- CreateIndex
CREATE INDEX "Vote_expiresAt_idx" ON "Vote"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_userId_cycleId_key" ON "Vote"("userId", "cycleId");
