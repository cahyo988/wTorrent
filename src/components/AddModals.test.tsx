import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import AddTorrentModal from "./AddTorrentModal";
import AddMagnetModal from "./AddMagnetModal";
import type { TorrentPreview } from "../types/torrent";

vi.mock("../lib/tauri", () => ({ pickDownloadFolder: vi.fn().mockResolvedValue(null) }));

const preview: TorrentPreview = {
  name: "Pack",
  infoHash: "b".repeat(40),
  totalBytes: 3072,
  files: [
    { index: 0, name: "a.txt", length: 1024 },
    { index: 1, name: "b.txt", length: 2048 },
  ],
};

test("AddTorrentModal sends no file filter when everything is selected", async () => {
  const onConfirm = vi.fn();
  render(<AddTorrentModal preview={preview} defaultFolder="D:/dl" onConfirm={onConfirm} onCancel={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(onConfirm).toHaveBeenCalledWith("D:/dl", undefined);
});

test("AddTorrentModal sends selected indices and blocks an empty selection", async () => {
  const onConfirm = vi.fn();
  render(<AddTorrentModal preview={preview} defaultFolder="D:/dl" onConfirm={onConfirm} onCancel={vi.fn()} />);
  await userEvent.click(screen.getByRole("checkbox", { name: "a.txt" }));
  await userEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(onConfirm).toHaveBeenCalledWith("D:/dl", [1]);

  await userEvent.click(screen.getByRole("button", { name: "Deselect All" }));
  expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
});

test("AddMagnetModal validates the link before enabling Add", async () => {
  const onConfirm = vi.fn();
  render(<AddMagnetModal defaultFolder="D:/dl" onConfirm={onConfirm} onCancel={vi.fn()} />);
  const box = screen.getByRole("textbox", { name: /magnet link/i });
  await userEvent.type(box, "http://example.com");
  expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  expect(screen.getByText(/valid magnet link/i)).toBeInTheDocument();

  await userEvent.clear(box);
  const uri = "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567";
  await userEvent.type(box, uri);
  await userEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(onConfirm).toHaveBeenCalledWith(uri, "D:/dl");
});
