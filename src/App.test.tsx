import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import App from "./App";

vi.mock("./lib/tauri", async () => ({
  torrentApi: {
    getSettings: vi.fn().mockResolvedValue({
      defaultDownloadDir: "C:/dl",
      theme: "dark",
      downloadLimitKbps: null,
      uploadLimitKbps: null,
    }),
    listTorrents: vi.fn().mockResolvedValue({
      torrents: [(await import("./test/fixtures")).makeTorrent()],
      global: {
        downloadSpeedBps: 2048,
        uploadSpeedBps: 0,
        activeCount: 1,
        totalCount: 1,
        dhtEnabled: true,
      },
    }),
  },
  onTorrentFileDrop: vi.fn().mockResolvedValue(() => {}),
  pickTorrentFile: vi.fn(),
  pickDownloadFolder: vi.fn(),
}));

test("loads settings, applies the dark theme and shows polled torrents", async () => {
  render(<App />);
  expect(screen.getByRole("button", { name: "Add .torrent" })).toBeInTheDocument();
  expect(await screen.findByText("ubuntu-24.04-desktop-amd64.iso")).toBeInTheDocument();
  expect(document.documentElement).toHaveClass("dark");
  expect(screen.getByText("DHT: On")).toBeInTheDocument();
});
