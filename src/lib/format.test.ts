import { describe, expect, it } from "vitest";
import {
  formatDurationShort,
  formatElapsedMs,
  formatFileSize,
  formatFps,
  formatTimestamp,
} from "@/lib/format";

describe("format utilities", () => {
  it("formats high-precision timestamps", () => {
    expect(formatTimestamp(0)).toBe("00:00:00.000");
    expect(formatTimestamp(65.432)).toBe("00:01:05.432");
    expect(formatTimestamp(3661.5)).toBe("01:01:01.500");
  });

  it("formats compact durations and elapsed milliseconds", () => {
    expect(formatDurationShort(42)).toBe("00:42");
    expect(formatDurationShort(3665)).toBe("01:01:05");
    expect(formatElapsedMs(450)).toBe("450 ms");
    expect(formatElapsedMs(4200)).toBe("00:04");
  });

  it("formats human-readable file sizes and FPS", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1024 * 1024 * 2.5)).toBe("2.50 MB");
    expect(formatFps(29.97)).toBe("29.97 fps");
    expect(formatFps(0)).toBe("—");
  });
});
