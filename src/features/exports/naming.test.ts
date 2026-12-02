import { describe, expect, it } from "vitest";
import type { SessionFrame } from "@/stores/session-context";
import {
  estimateConventionalBytes,
  estimateMosaicDimensions,
  previewCustomFrameNames,
} from "@/features/exports/naming";

const SAMPLE_FRAMES: SessionFrame[] = [
  {
    id: "f1",
    videoId: "v1",
    sequenceNumber: 1,
    timestampSeconds: 2.0,
    fileName: "frame_1.png",
    filePath: "C:\\tmp\\f1.png",
    thumbnailPath: "C:\\tmp\\t1.jpg",
    width: 1920,
    height: 1080,
    source: "smart",
    discarded: false,
    important: true,
    description: "Tela inicial",
    notes: "",
  },
  {
    id: "f2",
    videoId: "v1",
    sequenceNumber: 2,
    timestampSeconds: 7.0,
    fileName: "frame_2.png",
    filePath: "C:\\tmp\\f2.png",
    thumbnailPath: "C:\\tmp\\t2.jpg",
    width: 1920,
    height: 1080,
    source: "manual",
    discarded: false,
    important: false,
    description: "Modal aberto",
    notes: "",
  },
  {
    id: "f3",
    videoId: "v1",
    sequenceNumber: 3,
    timestampSeconds: 15.0,
    fileName: "frame_3.png",
    filePath: "C:\\tmp\\f3.png",
    thumbnailPath: "C:\\tmp\\t3.jpg",
    width: 1920,
    height: 1080,
    source: "smart",
    discarded: false,
    important: false,
    description: "Confirmação",
    notes: "",
  },
];

describe("Stage 7 custom naming and mosaic dimension estimators", () => {
  it("formats custom tokens safely and deduplicates colliding names", () => {
    const names = previewCustomFrameNames(
      SAMPLE_FRAMES,
      "Gravação Checkout.mp4",
      "{prefix}_{video}_{index}_{timestamp}",
      "Tela Ação",
      "jpg"
    );
    expect(names).toEqual([
      "tela_acao_gravacao_checkout_001_00-00-02.jpg",
      "tela_acao_gravacao_checkout_002_00-00-07.jpg",
      "tela_acao_gravacao_checkout_003_00-00-15.jpg",
    ]);

    const dedup = previewCustomFrameNames(
      SAMPLE_FRAMES.slice(0, 2),
      "demo.mp4",
      "{prefix}",
      "CON",
      "png"
    );
    expect(dedup[0]).not.toBe(dedup[1]);
    expect(dedup[0]).toBe("frame.png");
    expect(dedup[1]).toBe("frame_02.png");
  });

  it("computes multi-sheet mosaic dimensions and conventional export estimates", () => {
    const mosaic = estimateMosaicDimensions(
      SAMPLE_FRAMES,
      2,
      2,
      480,
      16,
      24,
      true,
      true,
      true,
      true
    );
    expect(mosaic.sheetsCount).toBe(2);
    expect(mosaic.sheetWidth).toBe(24 * 2 + 480 * 2 + 16);
    expect(mosaic.sheetHeight).toBeGreaterThan(270);
    expect(mosaic.estimatedTotalBytes).toBeGreaterThan(0);

    const pngBytes = estimateConventionalBytes(
      SAMPLE_FRAMES,
      "p1080",
      "png",
      90,
      false
    );
    const pdfBytes = estimateConventionalBytes(
      SAMPLE_FRAMES,
      "p720",
      "jpg",
      85,
      true
    );
    expect(pngBytes).toBeGreaterThan(pdfBytes);
    expect(pdfBytes).toBeGreaterThan(12 * 1024);
  });
});
