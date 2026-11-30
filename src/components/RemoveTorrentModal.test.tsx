import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import RemoveTorrentModal from "./RemoveTorrentModal";
import { makeTorrent } from "../test/fixtures";

function setup() {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<RemoveTorrentModal torrent={makeTorrent()} onConfirm={onConfirm} onCancel={onCancel} />);
  return { onConfirm, onCancel };
}

const deleteBox = () =>
  screen.getByRole("checkbox", { name: "Also delete downloaded files from disk" });

test("shows the torrent name and a confirmation prompt", () => {
  setup();
  expect(screen.getByText("ubuntu-24.04-desktop-amd64.iso")).toBeInTheDocument();
  expect(screen.getByText(/remove this torrent/i)).toBeInTheDocument();
});

test("delete-files checkbox is unchecked by default", () => {
  setup();
  expect(deleteBox()).not.toBeChecked();
});

test("Remove without checking keeps files on disk", async () => {
  const { onConfirm } = setup();
  await userEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(onConfirm).toHaveBeenCalledWith(false);
});

test("checking the box then Remove deletes files", async () => {
  const { onConfirm } = setup();
  await userEvent.click(deleteBox());
  await userEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(onConfirm).toHaveBeenCalledWith(true);
});

test("Cancel closes without removing", async () => {
  const { onConfirm, onCancel } = setup();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalled();
  expect(onConfirm).not.toHaveBeenCalled();
});
