import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import type { MediaToolsStatus, ProcessingEngine } from "@/engine";
import { setInterfaceLanguage } from "@/i18n";

function createTestEngine(status: MediaToolsStatus): ProcessingEngine {
  return {
    runtime: status.runtime,
    checkMediaTools: vi.fn().mockResolvedValue(status),
    probeVideo: vi.fn(),
  };
}

const READY_DESKTOP_STATUS: MediaToolsStatus = {
  runtime: "tauri",
  ffmpeg: {
    available: true,
    source: "path",
    path: "C:\\ffmpeg\\bin\\ffmpeg.exe",
    version: "ffmpeg version 7.1",
    error: null,
  },
  ffprobe: {
    available: true,
    source: "path",
    path: "C:\\ffmpeg\\bin\\ffprobe.exe",
    version: "ffprobe version 7.1",
    error: null,
  },
};

describe("App foundation", () => {
  beforeEach(async () => {
    await setInterfaceLanguage("pt-BR");
  });

  it("renders in pt-BR by default and displays real FFmpeg/FFprobe readiness", async () => {
    const engine = createTestEngine(READY_DESKTOP_STATUS);
    render(<App engine={engine} />);

    expect(screen.getByText("ExtraiFrame")).toBeInTheDocument();
    expect(screen.getByText("Vídeos da sessão")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });
  });

  it("switches interface language live without changing exported context language", async () => {
    const user = userEvent.setup();
    const engine = createTestEngine(READY_DESKTOP_STATUS);
    render(<App engine={engine} />);

    await waitFor(() => {
      expect(screen.getByText("FFmpeg e FFprobe prontos")).toBeInTheDocument();
    });

    const settingsButtons = screen.getAllByRole("button", {
      name: "Configurações",
    });
    expect(settingsButtons.length).toBeGreaterThan(0);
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
    const engine = createTestEngine(READY_DESKTOP_STATUS);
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
});
