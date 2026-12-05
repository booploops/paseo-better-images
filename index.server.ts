import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readImageChunk } from "./server/read-image.ts";
import { readImageRpc } from "./shared/rpc.ts";

export default function contribute(server: PluginServerContext) {
  server.handle(readImageRpc, (input) => readImageChunk(input));
  return () => {};
}
