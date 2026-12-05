import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/**
 * Reads one chunk of an image on the daemon.
 *
 * Chat images often live in a temp file on the daemon machine. The phone and a remote desktop
 * cannot read that disk, so the bytes cross the plugin connection. Chunks are a multiple of 3
 * bytes, so their base64 joins back into the file. `width` and `height` are null when the header
 * does not carry them.
 */
export const readImageRpc = defineRpc({
  name: "better-images.read",
  input: z.object({
    cwd: z.string(),
    path: z.string(),
    offset: z.number().int().min(0),
  }),
  output: z.object({
    base64: z.string(),
    mime: z.string(),
    width: z.number().nullable(),
    height: z.number().nullable(),
    size: z.number().int().nonnegative(),
    next: z.number().int().nonnegative(),
    done: z.boolean(),
  }),
});
