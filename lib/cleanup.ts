import { prisma } from './prisma';

const REJECTED_TTL_MS = 30 * 24 * 60 * 60 * 1000; 

export async function cleanupExpired() {
  const now = new Date();
  const rejectedCutoff = new Date(now.getTime() - REJECTED_TTL_MS);

  const votes = await prisma.vote.deleteMany({
    where: { expiresAt: { lte: now } },
  });

  const songs = await prisma.song.deleteMany({
    where: { expiresAt: { lte: now } },
  });

  
  const rejected = await prisma.song.deleteMany({
    where: { reviewStatus: 'rejected', reviewedAt: { lte: rejectedCutoff } },
  });

  return {
    votes: votes.count,
    songs: songs.count,
    rejected: rejected.count,
    cleanedAt: now.toISOString(),
  };
}


export async function cleanupRejected() {
  const result = await prisma.song.deleteMany({
    where: { reviewStatus: 'rejected' },
  });
  return { rejected: result.count, cleanedAt: new Date().toISOString() };
}
