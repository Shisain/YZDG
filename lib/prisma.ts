import type { PrismaClient } from '@prisma/client';
import { cloudDb } from './cloud-db';

type CloudExtensions = {
  createSongAtomic: typeof cloudDb.createSongAtomic;
  createVoteAtomic: typeof cloudDb.createVoteAtomic;
  song: PrismaClient['song'] & {
    updateReviewStatus: typeof cloudDb.song.updateReviewStatus;
  };
};

export const prisma = cloudDb as unknown as PrismaClient & CloudExtensions;
