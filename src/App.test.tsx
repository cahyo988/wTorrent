import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    // Metadata lookup that never finishes, like a magnet with no reachable peers.
    addMagnet: vi.fn(() => new Promise(() => {})),
  },
  onTorrentFileDrop: vi.fn().mockResolvedValue(() => {}),
  pickTorrentFile: vi.fn(),
  pickDownloadFolder: vi.fn(),
}));

test("loads settings, applies the dark theme and shows polled torrents", async () => {
  render(<App />);
  expect(screen.getByAltText("wTorrent logo")).toHaveAttribute("src", "/wtorrent-logo.svg");
  expect(screen.getByText("wTorrent")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add .torrent" })).toBeInTheDocument();
  expect(await screen.findByText("ubuntu-24.04-desktop-amd64.iso")).toBeInTheDocument();
  expect(document.documentElement).toHaveClass("dark");
  expect(screen.getByText("DHT: On")).toBeInTheDocument();
});

test("a magnet stays visible as pending while its metadata is fetched", async () => {
  render(<App />);
  await screen.findByText("ubuntu-24.04-desktop-amd64.iso");
  await userEvent.click(screen.getByRole("button", { name: "Add Magnet" }));
  await userEvent.type(
    screen.getByRole("textbox", { name: /magnet link/i }),
    "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Sintel",
  );
  await userEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(await screen.findByText(/fetching metadata/i)).toBeInTheDocument();
  expect(screen.getByText("Sintel")).toBeInTheDocument();
});
