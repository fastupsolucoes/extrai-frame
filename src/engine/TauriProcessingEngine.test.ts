import { describe, expect, it } from "vitest";
import { TauriProcessingEngine } from "@/engine/TauriProcessingEngine";

describe("TauriProcessingEngine", () => {
  it("reports browser runtime honestly without fabricating media tools", async () => {
    const engine = new TauriProcessingEngine();
    const status = await engine.checkMediaTools();

    expect(status.runtime).toBe("browser");
    expect(status.ffmpeg.available).toBe(false);
    expect(status.ffprobe.available).toBe(false);
    expect(status.ffmpeg.source).toBe("none");
  });

  it("rejects probeVideo when desktop runtime is not present", async () => {
    const engine = new TauriProcessingEngine();
    await expect(engine.probeVideo("sample.mp4")).rejects.toThrow(
      "DESKTOP_RUNTIME_REQUIRED"
    );
  });
});
