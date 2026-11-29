import { z } from 'zod';

export const youtubeVideoIdSchema = z.object({ videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/) });
