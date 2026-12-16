import { fpsToNumber } from "@hyperframes/core";
import { spawnStreamingEncoder } from "@hyperframes/engine";

export interface FrameTransform {
  startFrame: number;
  transform: (input: {
    data: Buffer;
    frame: number;
    fps: number;
    width: number;
    height: number;
    format: "jpeg" | "rgb48le";
  }) => Promise<Buffer>;
}

/** Starts an encoder that runs while frames are still being captured, one step below the capture's priority. */
export async function spawnCaptureEncoder(
  ...[outputPath, options, signal, config, hook]: [
    ...Parameters<typeof spawnStreamingEncoder>,
    FrameTransform?,
  ]
): ReturnType<typeof spawnStreamingEncoder> {
  const encoder = await spawnStreamingEncoder(
    outputPath,
    { ...options, belowNormalPriority: true },
    signal,
    config,
  );
  if (!hook) return encoder;
  const { width, height } = options;
  const fps = fpsToNumber(options.fps);
  const format = options.rawInputFormat === "rgb48le" ? "rgb48le" : "jpeg";
  let frame = hook.startFrame;
  const write = encoder.writeFrame;
  encoder.writeFrame = async (data) =>
    write(await hook.transform({ data, frame: frame++, fps, width, height, format }));
  return encoder;
}
