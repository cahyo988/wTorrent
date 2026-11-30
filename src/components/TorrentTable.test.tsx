import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import TorrentTable from "./TorrentTable";
import { makeTorrent } from "../test/fixtures";

function setup(torrents = [makeTorrent()]) {
  const props = {
    torrents,
    selectedId: null,
    onSelect: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onRemove: vi.fn(),
    onOpenFolder: vi.fn(),
  };
  render(<TorrentTable {...props} />);
  return props;
}

test("shows an empty state when there are no torrents", () => {
  setup([]);
  expect(screen.getByText(/no torrents/i)).toBeInTheDocument();
});

test("renders a row with formatted columns", () => {
  setup();
  const row = screen.getByRole("row", { name: /ubuntu-24\.04/ });
  const cells = within(row);
  expect(cells.getByText("1.00 GB")).toBeInTheDocument();
  expect(cells.getByText("50.0%")).toBeInTheDocument();
  expect(cells.getByText("Downloading")).toBeInTheDocument();
  expect(cells.getByText("2.0 KB/s")).toBeInTheDocument();
  expect(cells.getByText("0 B/s")).toBeInTheDocument();
  expect(cells.getByText("1m 5s")).toBeInTheDocument();
  expect(cells.getByText("3 (10)")).toBeInTheDocument();
});

test("clicking a row selects it", async () => {
  const props = setup();
  await userEvent.click(screen.getByText("ubuntu-24.04-desktop-amd64.iso"));
  expect(props.onSelect).toHaveBeenCalledWith(1);
});

test("right-click opens a context menu with Pause, Open Folder and Remove", async () => {
  const t = makeTorrent();
  const props = setup([t]);
  fireEvent.contextMenu(screen.getByText(t.name));
  const menu = screen.getByRole("menu");
  expect(within(menu).getByRole("menuitem", { name: "Open Folder" })).toBeInTheDocument();
  expect(within(menu).getByRole("menuitem", { name: "Remove" })).toBeInTheDocument();
  await userEvent.click(within(menu).getByRole("menuitem", { name: "Pause" }));
  expect(props.onPause).toHaveBeenCalledWith(t);
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

test("context menu offers Resume for a paused torrent", async () => {
  const t = makeTorrent({ status: "paused" });
  const props = setup([t]);
  fireEvent.contextMenu(screen.getByText(t.name));
  await userEvent.click(screen.getByRole("menuitem", { name: "Resume" }));
  expect(props.onResume).toHaveBeenCalledWith(t);
});

test("clicking a column header sorts rows", async () => {
  setup([makeTorrent({ id: 1, name: "b-file" }), makeTorrent({ id: 2, name: "a-file" })]);
  const names = () => screen.getAllByRole("row").slice(1).map((r) => r.textContent);
  expect(names()[0]).toContain("b-file");
  await userEvent.click(screen.getByRole("columnheader", { name: /name/i }));
  expect(names()[0]).toContain("a-file");
  await userEvent.click(screen.getByRole("columnheader", { name: /name/i }));
  expect(names()[0]).toContain("b-file");
});
