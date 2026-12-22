import { z } from 'zod';

export const chatMessageTextSchema = z.string().trim().min(1, 'Сообщение не должно быть пустым');

export const sendChatMessageSchema = z.object({ text: chatMessageTextSchema });
