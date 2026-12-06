import { z } from 'zod';

export const REQUEST_COUNTER_WIDGET = 'request-counter';
export const widgetTypeSchema = z.enum([REQUEST_COUNTER_WIDGET]);
export const widgetTokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const widgetKeyRequestSchema = z.object({ widgetType: widgetTypeSchema });
export type WidgetType = z.infer<typeof widgetTypeSchema>;
