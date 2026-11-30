import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import DetailPanel from "./DetailPanel";
import { makeTorrent } from "../test/fixtures";
import type { TorrentDetails } from "../types/torrent";

function details(included: boolean[]): TorrentDetails {
  return {
    summary: makeTorrent(),
    files: included.map((inc, i) => ({
      index: i,
      name: `file-${i}.bin`,
      length: 1024,
      downloadedBytes: 512,
      progress: 50,
      included: inc,
    })),
  };
}

async function openFiles(d: TorrentDetails) {
  const onUpdateFiles = vi.fn().mockResolvedValue(undefined);
  render(<DetailPanel details={d} onUpdateFiles={onUpdateFiles} />);
  await userEvent.click(screen.getByRole("tab", { name: "Files" }));
  return onUpdateFiles;
}

test("General tab shows info hash and save path", () => {
  render(<DetailPanel details={details([true])} onUpdateFiles={vi.fn()} />);
  expect(screen.getByText("a".repeat(40))).toBeInTheDocument();
  expect(screen.getByText("C:/Users/me/Downloads")).toBeInTheDocument();
});

test("unchecking a file sends the remaining selection", async () => {
  const onUpdateFiles = await openFiles(details([true, true, false]));
  await userEvent.click(screen.getByRole("checkbox", { name: "file-0.bin" }));
  expect(onUpdateFiles).toHaveBeenCalledWith([1]);
});

test("unchecking the last selected file is blocked with a warning", async () => {
  const onUpdateFiles = await openFiles(details([true, false]));
  await userEvent.click(screen.getByRole("checkbox", { name: "file-0.bin" }));
  expect(onUpdateFiles).not.toHaveBeenCalled();
  expect(screen.getByText(/at least one file/i)).toBeInTheDocument();
});
