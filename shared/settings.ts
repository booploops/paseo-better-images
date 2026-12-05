import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { DEFAULT_INLINE_MAX_HEIGHT, INLINE_MAX_HEIGHTS } from "./scale.ts";

const heightChoice = z.union([
  z.literal(INLINE_MAX_HEIGHTS[0]),
  z.literal(INLINE_MAX_HEIGHTS[1]),
  z.literal(INLINE_MAX_HEIGHTS[2]),
  z.literal(INLINE_MAX_HEIGHTS[3]),
  z.literal(INLINE_MAX_HEIGHTS[4]),
]);

/**
 * Per device: a phone and a large monitor should not share one pixel cap.
 * The client stores this. The daemon rejects device settings, so the server does not register them.
 */
export const imageSettings = defineSettings({
  id: "images",
  scope: "device",
  version: 1,
  schema: z.object({
    inlineMaxHeight: z.union([heightChoice, z.null()]).default(DEFAULT_INLINE_MAX_HEIGHT),
  }),
});
