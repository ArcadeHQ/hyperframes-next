import { afterEach, describe, expect, it, vi } from "vitest";
import { captureFrameToBuffer, isJumpSeek, type CaptureSession } from "./frameCapture.js";

describe("isJumpSeek", () => {
  it("treats a fresh session's first seek mid-timeline as a jump", () => {
    expect(isJumpSeek(undefined, 22.4)).toBe(true);
  });

  it("treats a fresh session's first seek at the composition top as a step", () => {
    expect(isJumpSeek(undefined, 0)).toBe(false);
    expect(isJumpSeek(undefined, 1 / 60)).toBe(false);
  });

  it("treats frame steps as steps at 24/30/60fps", () => {
    for (const fps of [24, 30, 60]) {
      expect(isJumpSeek(22.4, 22.4 + 1 / fps)).toBe(false);
    }
  });

  it("treats multi-second forward and backward moves as jumps", () => {
    expect(isJumpSeek(1.0, 22.4)).toBe(true);
    expect(isJumpSeek(22.4, 1.0)).toBe(true);
  });
});

describe("capturing a frame after a jump", () => {
  afterEach(() => vi.unstubAllGlobals());

  function sessionOnStubPage() {
    const order: string[] = [];
    const decode = async () => {
      order.push("bgDecode");
      return [];
    };
    const transition = { transitionProperty: "opacity", finish: () => order.push("settle") };
    vi.stubGlobal("window", {
      document: { getAnimations: () => [transition] },
      __hf: { seek: (t: number) => order.push(`seek:${t}`) },
      __hfDecodeDynamicCssBackgroundImages: decode,
      __hfWaitForSeekCompletion: async () => order.push("waitSeek"),
    });
    vi.stubGlobal("__hfDecodeDynamicCssBackgroundImages", decode);
    const evaluate = vi.fn(async (fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
      fn(...args),
    );
    const session = {
      page: {
        evaluate,
        screenshot: async () => Buffer.from("jpeg"),
        createCDPSession: async () => ({
          send: async () => ({ data: Buffer.from("jpeg").toString("base64") }),
          on: () => {},
          off: () => {},
        }),
      },
      options: { width: 640, height: 360, fps: { num: 30, den: 1 }, format: "jpeg" },
      isInitialized: true,
      captureMode: "screenshot",
      launchCaptureMode: "screenshot",
      onBeforeCapture: null,
      warnings: [],
      browserConsoleBuffer: [],
      scriptLoadFailures: [],
      pageErrors: [],
      subTimelineWaitMemo: {},
      capturePerf: {
        frames: 1,
        seekMs: 0,
        beforeCaptureMs: 0,
        screenshotMs: 0,
        totalMs: 0,
        frameMs: [],
      },
    } as unknown as CaptureSession;
    return { session, evaluate, order };
  }

  it("settles CSS transitions before the background decode with no late images", async () => {
    const { session, order } = sessionOnStubPage();

    await captureFrameToBuffer(session, 672, 672 / 30);

    expect(order).toEqual([`seek:${672 / 30}`, "settle", "bgDecode", "waitSeek"]);
  });

  it("keeps the next frame on the one-round-trip path, unsettled", async () => {
    const { session, evaluate, order } = sessionOnStubPage();
    await captureFrameToBuffer(session, 672, 672 / 30);
    order.length = 0;
    evaluate.mockClear();

    await captureFrameToBuffer(session, 673, 673 / 30);

    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(order).toEqual([`seek:${673 / 30}`, "bgDecode", "waitSeek"]);
  });

  it("jumps from the last captured frame, not the last jump", async () => {
    const { session, order } = sessionOnStubPage();
    for (const frame of [0, 1, 2, 3, 4, 5]) await captureFrameToBuffer(session, frame, frame / 30);
    expect(order).not.toContain("settle");
  });
});
