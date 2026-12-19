import { prisma } from './prisma';

export async function cleanupExpired() {
  const now = new Date();

  const votes = await prisma.vote.deleteMany({
    where: { expiresAt: { lte: now } },
  });

  const songs = await prisma.song.deleteMany({
    where: { expiresAt: { lte: now } },
  });

  return {
    votes: votes.count,
    songs: songs.count,
    cleanedAt: now.toISOString(),
  };
}