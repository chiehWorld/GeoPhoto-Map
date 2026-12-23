import { useState, useEffect } from "react";
export type Photo = {
  id: number;
  filename: string;
  latitude: number;
  longitude: number;
  thumb: string;
  timestamp: string | null;
  raw: string;
  path?: string;
};
const places: [string, number, number][] = [
  ["Lake Braies", 46.69, 12.09],
  ["Dolomites", 46.55, 12.04],
  ["Black Forest", 47.96, 8.18],
  ["Lake Como", 45.99, 9.26],
  ["Lake Garda", 45.65, 10.65],
  ["Chamonix", 45.92, 6.87],
  ["Lugano", 46, 8.95],
  ["Emmental", 46.94, 7.74],
  ["Matterhorn", 45.98, 7.66],
  ["Interlaken", 46.68, 7.86],
  ["Zermatt", 46.02, 7.74],
  ["Innsbruck", 47.27, 11.4],
  ["Bern", 46.95, 7.45],
  ["Lake Geneva", 46.45, 6.47],
  ["Lucerne", 47.05, 8.31],
  ["Sion", 46.23, 7.36],
];
const samples = places.map(([filename, latitude, longitude], i) => ({
  filename,
  latitude,
  longitude,
  id: -1 - i,
  thumb: "/demo/" + i + ".jpg",
  raw: "/demo/" + i + ".jpg",
  timestamp: new Date(
    Date.UTC(2025, 8, 24 - Math.floor(i / 4), 12 - (i % 4)),
  ).toISOString(),
}));
async function api(route: string, body?: unknown) {
  const r = await fetch(
    "/api/" + route,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!r.ok) throw Error("Request failed");
  return r.json();
}
export function useLibrary() {
  const [data, setData] = useState<{
    photos: Photo[];
    total: number;
    dirs: string[];
  } | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    let timer: number,
      stopped = false,
      last: string | undefined;
    async function check() {
      let delay = 4000;
      try {
        const s = await api("scan-status");
        if (stopped) return;
        setProgress(
          s.isScanning
            ? s.currentScanProcessed + " / " + s.currentScanTotal
            : "",
        );
        if (last !== s.lastScanTime || s.isScanning) {
          const [rows, stats, cfg] = await Promise.all([
            api("photos/mapped"),
            api("stats"),
            api("config"),
          ]);
          if (stopped) return;
          setData({
            total: stats.total,
            dirs: cfg.photosDirectories,
            photos: rows.map((p: Photo & { thumbnail_path: string }) => {
              const raw = "/api/photos-raw/" + p.id;
              return {
                ...p,
                raw,
                thumb: p.thumbnail_path
                  ? "/api/thumbnails/" + encodeURIComponent(p.thumbnail_path)
                  : raw,
              };
            }),
          });
          last = s.lastScanTime;
        }
        if (s.isScanning) delay = 1200;
        setError("");
      } catch {
        setError("Cannot reach the library. Retrying…");
        last = undefined;
      }
      if (!stopped) timer = window.setTimeout(check, delay);
    }
    check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [revision]);
  async function scan(dirs?: string[]) {
    setProgress("Scanning…");
    try {
      if (dirs) await api("config", { photosDirectories: dirs });
      await api("scan", {});
      reload((n) => n + 1);
      return true;
    } catch {
      setError("Could not start scan. Check folders and try again.");
      setProgress("");
      return false;
    }
  }
  const demo = data?.total === 0;
  return {
    data,
    photos: demo ? samples : data?.photos,
    demo,
    scan,
    progress,
    error,
  };
}
