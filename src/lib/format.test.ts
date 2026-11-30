import { describe, expect, test } from "vitest";
import {
  countByFilter,
  filterTorrents,
  formatBytes,
  formatEta,
  formatProgress,
  formatSpeed,
  magnetLabel,
} from "./format";
import type { TorrentStatus, TorrentSummary } from "../types/torrent";

function torrent(id: number, name: string, status: TorrentStatus): TorrentSummary {
  return {
    id,
    name,
    infoHash: "x".repeat(40),
    totalBytes: 100,
    downloadedBytes: 50,
    uploadedBytes: 0,
    progress: 50,
    status,
    downloadSpeedBps: 0,
    uploadSpeedBps: 0,
    etaSeconds: null,
    peersConnected: 0,
    peersSeen: 0,
    savePath: "C:/dl",
    error: null,
  };
}

describe("formatBytes", () => {
  test("formats each unit with fixed precision", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1048576)).toBe("1.00 MB");
    expect(formatBytes(1073741824)).toBe("1.00 GB");
    expect(formatBytes(1099511627776)).toBe("1.00 TB");
  });

  test("treats negative and NaN as zero", () => {
    expect(formatBytes(-5)).toBe("0 B");
    expect(formatBytes(NaN)).toBe("0 B");
  });
});

test("formatSpeed appends /s", () => {
  expect(formatSpeed(0)).toBe("0 B/s");
  expect(formatSpeed(2048)).toBe("2.0 KB/s");
});

test("formatEta handles unknown, seconds, minutes, hours and days", () => {
  expect(formatEta(null)).toBe("∞");
  expect(formatEta(0)).toBe("0s");
  expect(formatEta(65)).toBe("1m 5s");
  expect(formatEta(3661)).toBe("1h 1m");
  expect(formatEta(90000)).toBe("1d 1h");
});

test("formatProgress clamps and never prints NaN", () => {
  expect(formatProgress(45.27)).toBe("45.3%");
  expect(formatProgress(100)).toBe("100.0%");
  expect(formatProgress(150)).toBe("100.0%");
  expect(formatProgress(NaN)).toBe("0.0%");
});

describe("filterTorrents / countByFilter", () => {
  const list = [
    torrent(1, "Ubuntu ISO", "downloading"),
    torrent(2, "Debian ISO", "checking"),
    torrent(3, "Big Buck Bunny", "seeding"),
    torrent(4, "Sintel", "completed"),
    torrent(5, "Arch", "paused"),
    torrent(6, "Broken", "error"),
  ];

  test("filters by status group", () => {
    const ids = (f: Parameters<typeof filterTorrents>[1]) =>
      filterTorrents(list, f, "").map((t) => t.id);
    expect(ids("all")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ids("downloading")).toEqual([1, 2]);
    expect(ids("completed")).toEqual([3, 4]);
    expect(ids("seeding")).toEqual([3]);
    expect(ids("paused")).toEqual([5]);
  });

  test("searches names case-insensitively within the filter", () => {
    expect(filterTorrents(list, "all", "iso").map((t) => t.id)).toEqual([1, 2]);
    expect(filterTorrents(list, "downloading", "  UBUNTU ").map((t) => t.id)).toEqual([1]);
  });

  test("counts every filter", () => {
    expect(countByFilter(list)).toEqual({
      all: 6,
      downloading: 2,
      completed: 2,
      seeding: 1,
      paused: 1,
    });
  });
});

test("magnetLabel prefers the display name and falls back to the hash", () => {
  const hash = "0123456789abcdef0123456789abcdef01234567";
  expect(magnetLabel(`magnet:?xt=urn:btih:${hash}&dn=Big+Buck%20Bunny`)).toBe("Big Buck Bunny");
  expect(magnetLabel(`magnet:?xt=urn:btih:${hash}`)).toBe(hash);
});
