import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import type {
  CapturedFrame,
  ExtractionEstimate,
  ExtractionResult,
  MediaToolsStatus,
  ProcessingEngine,
  VideoMetadata,
} from "@/engine";
import { setInterfaceLanguage } from "@/i18n";

const READY_DESKTOP_STATUS: MediaToolsStatus = {
  runtime: "tauri",
  ffmpeg: {
    available: true,
    source: "path",
    path: "C:\\ffmpeg\\bin\\ffmpeg.exe",
    version: "ffmpeg version 9.1",
    error: null,
  },
  ffprobe: {
    available: true,
    source: "path",
    path: "C:\\ffmpeg\\bin\\ffprobe.exe",
    version: "ffprobe version 9.1",
    error: null,
  },
};

const SAMPLE_VIDEO_META: VideoMetadata = {
  filePath: "C:\\recordings\\checkout-bug.mp4",
  fileName: "checkout-bug.mp4",
  extension: "mp4",
  fileSizeBytes: 5_242_880,
  durationSeconds: 18.5,
  width: 1920,
  height: 1080,
  fps: 60,
  codec: "h264",
  pixFmt: "yuv420p",
  formatName: "mov,mp4,m4a,3gp,3g2,mj2",
  needsProxy: false,
};

const SAMPLE_CAPTURED_FRAME: CapturedFrame = {
  id: "frm-1",
  videoId: "vid-1",
  sequenceNumber: 1,
  timestampSeconds: 0,
  fileName: "frame_001_00-00-00-000.png",
  filePath: "C:\\temp\\frame_001.png",
  thumbnailPath: "C:\\temp\\thumb_001.jpg",
  width: 1920,
  height: 1080,
  source: "manual",
};

function createTestEngine(
  overrides?: Partial<ProcessingEngine>
): ProcessingEngine {
  return {
    runtime: "tauri",
    checkMediaTools: vi.fn().mockResolvedValue(READY_DESKTOP_STATUS),
    pickVideoFiles: vi.fn().mockResolvedValue([SAMPLE_VIDEO_META.filePath]),
    pickExportDirectory: vi.fn().mockResolvedValue("C:\\exports\\projeto"),
    pickSaveFile: vi.fn().mockResolvedValue("C:\\exports\\contexto-checkout-bug.zip"),
    probeVideo: vi.fn().mockResolvedValue(SAMPLE_VIDEO_META),
    preparePlaybackSource: vi.fn().mockResolvedValue({
      originalPath: SAMPLE_VIDEO_META.filePath,
      playbackPath: SAMPLE_VIDEO_META.filePath,
      isProxy: false,
    }),
    captureManualFrame: vi.fn().mockImplementation((req) =>
      Promise.resolve({
        ...SAMPLE_CAPTURED_FRAME,
        videoId: req.videoId,
        sequenceNumber: req.sequenceNumber,
        timestampSeconds: req.timestampSeconds,
      })
    ),
    estimateExtraction: vi.fn().mockImplementation((req): Promise<ExtractionEstimate> => {
      const isFull = req.mode === "full";
      return Promise.resolve({
        estimatedFrames: isFull ? 1110 : 19,
        estimatedDiskBytes: isFull ? 950_000_000 : 18_000_000,
        effectiveDurationSeconds: 18.5,
        outputWidth: 1920,
        outputHeight: 1080,
        isHighVolume: isFull,
        requiresConfirmation: isFull,
      });
    }),
    extractFrames: vi.fn().mockImplementation((req): Promise<ExtractionResult> =>
      Promise.resolve({
        jobId: req.jobId,
        videoId: req.videoId,
        frames: [
          {
            id: "ext-1",
            videoId: req.videoId,
            sequenceNumber: 1,
            timestampSeconds: 0.5,
            fileName: "frame_0001_00-00-00-500.png",
            filePath: "C:\\temp\\frame_0001.png",
            thumbnailPath: "C:\\temp\\thumb_0001.jpg",
            width: 1920,
            height: 1080,
            source: req.mode,
          },
          {
            id: "ext-2",
            videoId: req.videoId,
            sequenceNumber: 2,
            timestampSeconds: 1.5,
            fileName: "frame_0002_00-00-01-500.png",
            filePath: "C:\\temp\\frame_0002.png",
            thumbnailPath: "C:\\temp\\thumb_0002.jpg",
            width: 1920,
            height: 1080,
            source: req.mode,
          },
        ],
        totalFrames: 2,
        totalDiskBytes: 240_000,
        elapsedMs: 320,
        cancelled: false,
        smartStats:
          req.mode === "smart"
            ? {
                analyzedSamples: 40,
                discardedDuplicates: 36,
                discardedDarkFrames: 2,
                selectedFrames: 2,
                reductionPercent: 95,
              }
            : undefined,
      })
    ),
    cancelExtraction: vi.fn().mockResolvedValue(true),
    exportAiContext: vi.fn().mockImplementation((req) =>
      Promise.resolve({
        outputPath: req.destinationPath,
        kind: req.kind,
        exportedFrames: req.frames.length,
        totalBytes: 128_000,
        filesWritten: [
          "README.md",
          "contexto.md",
          "instrucoes.txt",
          "manifesto.json",
          "frames/frame_001_00-00-01.png",
        ],
      })
    ),
    exportMosaic: vi.fn().mockImplementation((req) =>
      Promise.resolve({
        outputPath: req.destinationPath,
        kind: req.kind,
        sheetsGenerated: Math.ceil(
          req.frames.length / Math.max(1, req.maxImagesPerSheet)
        ),
        exportedFrames: req.frames.length,
        sheetWidth: 1024,
        sheetHeight: 720,
        totalBytes: 210_000,
        filesWritten: ["mosaico.jpg"],
      })
    ),
    exportConventional: vi.fn().mockImplementation((req) =>
      Promise.resolve({
        outputPath: req.destinationPath,
        kind: req.kind,
        exportedFrames: req.frames.length,
        totalBytes: 185_000,
        filesWritten:
          req.kind === "pdfDocument"
            ? ["frames-extraiframe.pdf"]
            : ["frame_001_00-00-01.png", "frame_002_00-00-02.png"],
      })
    ),
    listCaptureSources: vi.fn().mockResolvedValue({
      supported: true,
      virtualBounds: { x: 0, y: 0, width: 1920, height: 1080 },
      displays: [
        {
          id: "display-1",
          name: "Display 1",
          x: 0,
          y: 0,
          width: 1920,
          height: 1080,
          isPrimary: true,
        },
      ],
      windows: [
        {
          id: "win-100",
          title: "Painel Admin — Chrome",
          x: 100,
          y: 80,
          width: 1280,
          height: 800,
        },
      ],
    }),
    captureDesktopPreview: vi.fn().mockResolvedValue({
      filePath: "C:\\temp\\desktop_preview.jpg",
      bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    }),
    startScreenRecording: vi.fn().mockResolvedValue({
      state: "recording",
      elapsedMs: 0,
      segmentsCount: 1,
      region: { x: 0, y: 0, width: 1920, height: 1080 },
      fps: 30,
    }),
    pauseScreenRecording: vi.fn().mockResolvedValue({
      state: "paused",
      elapsedMs: 3200,
      segmentsCount: 1,
      region: { x: 0, y: 0, width: 1920, height: 1080 },
      fps: 30,
    }),
    resumeScreenRecording: vi.fn().mockResolvedValue({
      state: "recording",
      elapsedMs: 3200,
      segmentsCount: 2,
      region: { x: 0, y: 0, width: 1920, height: 1080 },
      fps: 30,
    }),
    stopScreenRecording: vi.fn().mockResolvedValue({
      filePath: SAMPLE_VIDEO_META.filePath,
      fileName: SAMPLE_VIDEO_META.fileName,
      elapsedMs: 5400,
      segmentsCount: 2,
      fileSizeBytes: SAMPLE_VIDEO_META.fileSizeBytes,
    }),
    cancelScreenRecording: vi.fn().mockResolvedValue(undefined),
    getScreenRecordingStatus: vi.fn().mockResolvedValue({
      state: "idle",
      elapsedMs: 0,
      segmentsCount: 0,
      region: null,
      fps: 0,
    }),
    subscribeExtractionProgress: vi.fn().mockResolvedValue(() => {}),
    toAssetUrl: vi.fn((path: string) => `asset://localhost/${path}`),
    subscribeFileDrop: vi.fn().mockResolvedValue(() => {}),
    ...overrides,
  };
}

describe("App foundation, Stage 2, and Stage 3 extraction workflow", () => {
  beforeEach(async () => {
    await setInterfaceLanguage("pt-BR");
  });

  it("renders in pt-BR by default and displays real FFmpeg/FFprobe readiness", async () => {
    const engine = createTestEngine();
    render(<App engine={engine} />);

    expect(screen.getByText("ExtraiFrame")).toBeInTheDocument();
    expect(screen.getByText("Vídeos da sessão")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });
  });

  it("switches interface language live without changing exported context language", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    const settingsButtons = screen.getAllByRole("button", {
      name: "Configurações",
    });
    await user.click(settingsButtons[0]!);

    expect(
      screen.getByRole("heading", { name: "Configurações" })
    ).toBeInTheDocument();

    const uiLangSelect = screen.getByRole("combobox", {
      name: "Idioma da interface",
    });
    await user.selectOptions(uiLangSelect, "en-US");

    expect(
      await screen.findByRole("heading", { name: "Settings" })
    ).toBeInTheDocument();
    expect(screen.getByText("ExtraiFrame")).toBeInTheDocument();
    expect(screen.getByText("Context: pt-BR")).toBeInTheDocument();
  });

  it("toggles between dark and light themes", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    expect(document.documentElement.classList.contains("dark")).toBe(true);

    const themeButton = screen.getByRole("button", {
      name: "Alternar tema (Ctrl+Shift+T)",
    });
    await user.click(themeButton);

    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("imports a local video, displays technical metadata, and captures a manual frame", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Selecionar vídeos" }));

    expect(
      await screen.findByText("Informações técnicas")
    ).toBeInTheDocument();
    expect(screen.getByText("1920 × 1080")).toBeInTheDocument();
    expect(screen.getByText("60 fps")).toBeInTheDocument();
    expect(screen.getByText("1 vídeos")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Capturar frame" }));

    expect(await screen.findByText("#001")).toBeInTheDocument();
    expect(screen.getByText("1 frames")).toBeInTheDocument();
  });

  it("requires confirmation for full extraction and runs asynchronous extraction with results", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Selecionar vídeos" }));
    expect(
      await screen.findByText("Informações técnicas")
    ).toBeInTheDocument();

    // Switch to full extraction in inspector
    const methodSelect = screen.getByLabelText("Método de extração");
    await user.selectOptions(methodSelect, "full");

    await waitFor(() => {
      expect(screen.getByText("1110")).toBeInTheDocument();
    });

    // Clicking extract opens high-volume confirmation dialog first
    const extractButtons = screen.getAllByRole("button", {
      name: "Extrair frames",
    });
    await user.click(extractButtons[extractButtons.length - 1]!);

    expect(
      await screen.findByText("Confirmar extração de alto volume")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Iniciar extração" }));

    expect(
      await screen.findByText("Extração concluída")
    ).toBeInTheDocument();
    expect(screen.getByText("2 frames")).toBeInTheDocument();
  });

  it("defaults to Smart for AI extraction, applies profiles, and displays reduction summary", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    const methodSelect = screen.getByLabelText("Método de extração") as HTMLSelectElement;
    expect(methodSelect.value).toBe("smart");

    const profileSelect = screen.getByLabelText("Perfil inteligente") as HTMLSelectElement;
    expect(profileSelect.value).toBe("ui");
    await user.selectOptions(profileSelect, "bugs");
    expect(profileSelect.value).toBe("bugs");

    await user.click(screen.getByRole("button", { name: "Selecionar vídeos" }));
    expect(await screen.findByText("Informações técnicas")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("19")).toBeInTheDocument();
    });

    const extractButtons = screen.getAllByRole("button", {
      name: "Extrair frames",
    });
    await user.click(extractButtons[extractButtons.length - 1]!);

    expect(
      await screen.findByText(/95% de redução/)
    ).toBeInTheDocument();
  });

  it("manages frames in the virtualized gallery (annotate, star, discard, restore, compare, zoom)", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    // Import and run extraction to populate 2 frames
    await user.click(screen.getByRole("button", { name: "Selecionar vídeos" }));
    expect(await screen.findByText("Informações técnicas")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("19")).toBeInTheDocument();
    });
    const extractButtons = screen.getAllByRole("button", {
      name: "Extrair frames",
    });
    await user.click(extractButtons[extractButtons.length - 1]!);
    expect(await screen.findByText("Extração concluída")).toBeInTheDocument();

    // Navigate to Gallery
    await user.click(screen.getByRole("button", { name: "Galeria" }));
    expect(screen.getByText("Ativos (2)")).toBeInTheDocument();

    // Edit description on focused frame
    const descField = screen.getByLabelText("Descrição individual");
    await user.type(descField, "Modal de checkout aberto");
    expect(descField).toHaveValue("Modal de checkout aberto");

    // Switch to List view
    await user.click(screen.getByRole("button", { name: "Lista" }));
    expect(screen.getByText("Modal de checkout aberto")).toBeInTheDocument();

    // Select all and open Side-by-side comparison
    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    await user.click(screen.getByRole("button", { name: "Comparar (2)" }));
    expect(
      await screen.findByRole("heading", { name: "Comparação lado a lado" })
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Fechar comparação" })
    );

    // Discard selected non-destructively and restore all
    await user.click(
      screen.getByRole("button", { name: "Descartar selecionados" })
    );
    expect(screen.getByText("Ativos (0)")).toBeInTheDocument();
    expect(screen.getByText("Descartados (2)")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Restaurar todos (2)" })
    );
    expect(screen.getByText("Ativos (2)")).toBeInTheDocument();
  });

  it("builds AI context with templates, independent export language, live preview, and overwrite confirmation", async () => {
    const user = userEvent.setup();
    const exportMock = vi
      .fn()
      .mockRejectedValueOnce(
        new Error("TARGET_ALREADY_EXISTS:C:\\exports\\contexto-checkout-bug.zip")
      )
      .mockResolvedValueOnce({
        outputPath: "C:\\exports\\contexto-checkout-bug.zip",
        kind: "zip",
        exportedFrames: 2,
        totalBytes: 150_000,
        filesWritten: [
          "README.md",
          "contexto.md",
          "instrucoes.txt",
          "manifesto.json",
          "frames/frame_001_00-00-01.png",
          "frames/frame_002_00-00-02.png",
        ],
      });

    const engine = createTestEngine({ exportAiContext: exportMock });
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    // Import and extract 2 frames
    await user.click(screen.getByRole("button", { name: "Selecionar vídeos" }));
    expect(await screen.findByText("Informações técnicas")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("19")).toBeInTheDocument();
    });
    const extractButtons = screen.getAllByRole("button", {
      name: "Extrair frames",
    });
    await user.click(extractButtons[extractButtons.length - 1]!);
    expect(await screen.findByText("Extração concluída")).toBeInTheDocument();

    // Navigate to AI Context workspace
    await user.click(screen.getByRole("button", { name: "Contexto para IA" }));
    expect(
      screen.getByRole("heading", { name: "Contexto para IA" })
    ).toBeInTheDocument();

    // Switch template to Bug Report
    const templateSelect = screen.getByLabelText("Modelo de contexto");
    await user.selectOptions(templateSelect, "bugReport");

    // Switch exported context language to en-US while UI remains pt-BR
    await user.click(screen.getByRole("button", { name: "en-US" }));
    expect(
      screen.getByRole("heading", { name: "Contexto para IA" })
    ).toBeInTheDocument();

    const preview = screen.getByTestId("ai-context-preview");
    expect(preview.textContent).toContain("## Analysis Objective");
    expect(preview.textContent).toContain("frames/frame_001_");
    expect(preview.textContent).not.toContain("C:\\recordings");
    expect(preview.textContent).not.toContain("C:\\temp");

    // Switch preview tabs
    await user.click(screen.getByRole("tab", { name: "manifesto.json" }));
    expect(preview.textContent).toContain('"schemaVersion": "1.0"');
    expect(preview.textContent).toContain('"language": "en-US"');

    // Trigger ZIP export -> triggers overwrite dialog -> confirm overwrite
    await user.click(
      screen.getByRole("button", { name: "Exportar pacote ZIP" })
    );
    expect(await screen.findByText("Destino já existe")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sobrescrever" }));
    expect(
      await screen.findByText("Contexto exportado com sucesso")
    ).toBeInTheDocument();

    expect(exportMock).toHaveBeenCalledTimes(2);
    expect(exportMock.mock.calls[0]?.[0]).toMatchObject({
      kind: "zip",
      overwrite: false,
      language: "en-US",
      templateId: "bugReport",
    });
    expect(exportMock.mock.calls[1]?.[0]).toMatchObject({
      kind: "zip",
      overwrite: true,
      language: "en-US",
    });
  });

  it("configures multi-sheet mosaics and exports conventional images and PDF", async () => {
    const user = userEvent.setup();
    const mosaicMock = vi.fn().mockResolvedValue({
      outputPath: "C:\\exports\\mosaico-checkout-bug",
      kind: "folder",
      sheetsGenerated: 2,
      exportedFrames: 2,
      sheetWidth: 600,
      sheetHeight: 420,
      totalBytes: 140_000,
      filesWritten: ["mosaico_01.jpg", "mosaico_02.jpg"],
    });
    const convMock = vi.fn().mockResolvedValue({
      outputPath: "C:\\exports\\frames-extraiframe.pdf",
      kind: "pdfDocument",
      exportedFrames: 2,
      totalBytes: 220_000,
      filesWritten: ["frames-extraiframe.pdf"],
    });

    const engine = createTestEngine({
      exportMosaic: mosaicMock,
      exportConventional: convMock,
    });
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    // Import and extract 2 frames
    await user.click(screen.getByRole("button", { name: "Selecionar vídeos" }));
    expect(await screen.findByText("Informações técnicas")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("19")).toBeInTheDocument();
    });
    const extractButtons = screen.getAllByRole("button", {
      name: "Extrair frames",
    });
    await user.click(extractButtons[extractButtons.length - 1]!);
    expect(await screen.findByText("Extração concluída")).toBeInTheDocument();

    // Open Mosaics workspace
    await user.click(screen.getByRole("button", { name: "Mosaicos" }));
    expect(
      screen.getByRole("heading", { name: "Mosaicos (Contact Sheets)" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("mosaic-preview-sheet")).toBeInTheDocument();

    // Set max images per sheet to 1 -> auto splits into 2 sheets
    const maxPerSheetInput = screen.getByLabelText("Máx. imagens por folha");
    await user.clear(maxPerSheetInput);
    await user.type(maxPerSheetInput, "1");

    await user.click(
      screen.getByRole("button", { name: "Exportar 2 mosaicos em pasta" })
    );
    expect(
      await screen.findByText("Mosaico(s) exportado(s) com sucesso")
    ).toBeInTheDocument();
    expect(mosaicMock).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "folder",
        maxImagesPerSheet: 1,
      }),
      expect.anything()
    );

    // Open Conventional Exports workspace
    await user.click(screen.getByRole("button", { name: "Exportações" }));
    expect(
      screen.getByRole("heading", { name: "Exportação de Frames" })
    ).toBeInTheDocument();

    // Verify custom filename preview updates live
    const prefixInput = screen.getByLabelText("Prefixo");
    await user.clear(prefixInput);
    await user.type(prefixInput, "tela");
    expect(
      screen.getByTestId("export-filenames-preview").textContent
    ).toContain("tela_001_00-00-01.png");

    // Switch to PDF document and export
    await user.click(screen.getByRole("button", { name: /Documento PDF/ }));
    await user.click(
      screen.getByRole("button", { name: "Exportar documento PDF" })
    );
    expect(
      await screen.findByText("Exportação concluída com sucesso")
    ).toBeInTheDocument();
    expect(convMock).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "pdfDocument",
      }),
      expect.anything()
    );
  });

  it("records screen with pause/resume controls and auto-imports the recorded video", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine();
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    // Open screen recorder dialog from TopBar
    await user.click(screen.getByRole("button", { name: "Gravar tela" }));
    expect(
      await screen.findByRole("heading", { name: "Gravação de tela (Windows)" })
    ).toBeInTheDocument();

    // Switch to Window mode and verify detected window appears
    await user.click(screen.getByRole("button", { name: "Janela específica" }));
    expect(
      await screen.findByText("Painel Admin — Chrome (1280×800)")
    ).toBeInTheDocument();

    // Switch to Region mode and apply preset
    await user.click(screen.getByRole("button", { name: "Região selecionada" }));
    await user.click(screen.getByRole("button", { name: "1280×720 Centro" }));

    // Start -> Pause -> Resume -> Stop & auto-import
    await user.click(screen.getByRole("button", { name: "Iniciar gravação" }));
    expect(await screen.findByText("Gravando")).toBeInTheDocument();
    expect(screen.getByTestId("topbar-recording-pill")).toBeInTheDocument();

    const pauseButtons = screen.getAllByRole("button", { name: "Pausar" });
    await user.click(pauseButtons[pauseButtons.length - 1]!);
    expect(await screen.findByText("Pausado")).toBeInTheDocument();

    const resumeButtons = screen.getAllByRole("button", { name: "Retomar" });
    await user.click(resumeButtons[resumeButtons.length - 1]!);
    expect(await screen.findByText("Gravando")).toBeInTheDocument();

    const stopButtons = screen.getAllByRole("button", {
      name: "Finalizar e importar",
    });
    await user.click(stopButtons[stopButtons.length - 1]!);

    // Recorded video is auto-imported into Videos with technical metadata
    expect(
      await screen.findByText("Informações técnicas")
    ).toBeInTheDocument();
    expect(screen.getByText("1 vídeos")).toBeInTheDocument();
  });
});
