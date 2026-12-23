import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import Database from "better-sqlite3";
import exifr from "exifr";
import sharp from "sharp";
import { fileURLToPath } from "url";
import heicConvert from "heic-convert";
import { execFile } from "child_process";
import { promisify } from "util";
import { randomUUID } from "crypto";
const run = promisify(execFile);
let hasExifTool = true;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database(process.env.NODE_ENV === 'production' ? "/app/data/photos.db" : "photos.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT UNIQUE,
    filename TEXT,
    latitude REAL,
    longitude REAL,
    timestamp TEXT,
    has_gps INTEGER DEFAULT 0,
    thumbnail_path TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_has_gps ON photos(has_gps);
  CREATE INDEX IF NOT EXISTS idx_path ON photos(path);
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Load configuration helper
  const loadConfig = () => {
    const configDir = process.env.NODE_ENV === 'production' ? "/app/data" : __dirname;
    const configPath = path.join(configDir, "config.json");
    let cfg = { photosDirectories: ["./photos"] };
    if (fs.existsSync(configPath)) {
      try {
        cfg = JSON.parse(fs.readFileSync(configPath, "utf-8"));
        // Ensure it's an array for backward compatibility or single string
        if (typeof cfg.photosDirectories === "string") {
          cfg.photosDirectories = [cfg.photosDirectories];
        } else if (!(cfg as any).photosDirectories && (cfg as any).photosDirectory) {
          cfg.photosDirectories = [(cfg as any).photosDirectory];
        }
      } catch (e) {
        console.error("Error reading config.json, using defaults", e);
      }
    }
    return cfg;
  };

  const saveConfig = (cfg: any) => {
    const configDir = process.env.NODE_ENV === 'production' ? "/app/data" : __dirname;
    const configPath = path.join(configDir, "config.json");
    fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2));
  };

  const THUMBS_DIR = path.join(__dirname, "thumbnails");
  if (!fs.existsSync(THUMBS_DIR)) fs.mkdirSync(THUMBS_DIR, { recursive: true });

  // Serve thumbnails
  app.use("/api/thumbnails", express.static(THUMBS_DIR));

  // API: Serve raw photo by ID
  app.get("/api/photos-raw/:id", (req, res) => {
    const photo = db.prepare("SELECT path FROM photos WHERE id = ?").get(req.params.id) as { path: string } | undefined;
    if (photo && fs.existsSync(photo.path)) {
      res.sendFile(photo.path);
    } else {
      res.status(404).send("Not found");
    }
  });

  // API: Get photo stats (Fast)
  app.get("/api/stats", (req, res) => {
    const total = db.prepare("SELECT COUNT(*) as count FROM photos").get() as { count: number };
    const mapped = db.prepare("SELECT COUNT(*) as count FROM photos WHERE has_gps = 1").get() as { count: number };
    res.json({
      total: total.count,
      mapped: mapped.count
    });
  });

  // API: Get only mapped photos for the map (Lightweight)
  app.get("/api/photos/mapped", (req, res) => {
    const photos = db.prepare("SELECT id, latitude, longitude, thumbnail_path, filename, timestamp, path FROM photos WHERE has_gps = 1").all();
    res.json(photos);
  });

  // API: Get current config
  app.get("/api/config", (req, res) => {
    res.json(loadConfig());
  });

  app.post("/api/config", (req, res) => {
    const { photosDirectories } = req.body;
    if (!Array.isArray(photosDirectories)) {
      return res.status(400).json({ error: "photosDirectories must be an array" });
    }
    const cfg = loadConfig();
    cfg.photosDirectories = photosDirectories;
    saveConfig(cfg);
    res.json({ success: true, config: cfg });
  });

  // Scanning Logic
  let isScanning = false;
  let lastScanTime: string | null = null;
  let currentScanTotal = 0;
  let currentScanProcessed = 0;

  const getAllFiles = (dirPath: string, arrayOfFiles: string[] = []) => {
    try {
      if (!fs.existsSync(dirPath)) {
        console.error(`Directory does not exist: ${dirPath}`);
        return arrayOfFiles;
      }
      
      const files = fs.readdirSync(dirPath);
      if (files.length === 0) {
        console.warn(`Directory is empty: ${dirPath}`);
      }

      files.forEach((file) => {
        try {
          const fullPath = path.join(dirPath, file);
          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            arrayOfFiles = getAllFiles(fullPath, arrayOfFiles);
          } else {
            arrayOfFiles.push(fullPath);
          }
        } catch (e) {
          console.warn(`Could not access ${file} in ${dirPath}: ${e.message}`);
        }
      });
    } catch (e) {
      console.error(`Error reading directory ${dirPath}: ${e.message}`);
    }

    return arrayOfFiles;
  };

  const performScan = async () => {
    if (isScanning) return;
    isScanning = true;
    console.log("Starting background scan...");
    
    const currentConfig = loadConfig();
    const imageExtensions = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tiff", ".tif", ".bmp"];
    let addedCount = 0;
    
    currentScanTotal = 0;
    currentScanProcessed = 0;

    try {
      // First pass: count all image files to get total
      const allDirsFiles: { dir: string, files: string[] }[] = [];
      for (const dir of currentConfig.photosDirectories) {
        const PHOTOS_DIR = path.isAbsolute(dir) ? dir : path.join(__dirname, dir);
        if (fs.existsSync(PHOTOS_DIR)) {
          const files = getAllFiles(PHOTOS_DIR);
          const imageFiles = files.filter(f => imageExtensions.includes(path.extname(f).toLowerCase()));
          allDirsFiles.push({ dir: PHOTOS_DIR, files: imageFiles });
          currentScanTotal += imageFiles.length;
        }
      }

      console.log(`Total images to scan: ${currentScanTotal}`);

      for (const item of allDirsFiles) {
        for (const filePath of item.files) {
          try {
            currentScanProcessed++;
            const ext = path.extname(filePath).toLowerCase();
            const file = path.basename(filePath);
            const existing = db.prepare("SELECT id FROM photos WHERE path = ?").get(filePath);
            
            if (existing) continue;

            const metadata = await exifr.parse(filePath).catch(() => null);
            let lat = metadata?.latitude ?? null;
            let lng = metadata?.longitude ?? null;
            let date = metadata?.DateTimeOriginal || metadata?.CreateDate;
            if (hasExifTool && (lat == null || lng == null)) {
              try {
                const { stdout } = await run("exiftool", ["-j", "-n", filePath]);
                const [extra] = JSON.parse(stdout);
                lat = extra.GPSLatitude ?? null;
                lng = extra.GPSLongitude ?? null;
                date = extra.DateTimeOriginal || extra.CreateDate || date;
              } catch (err) {
                if (err.code === "ENOENT") hasExifTool = false;
                console.warn(`ExifTool unavailable for ${file}: ${err.message}`);
              }
            }
            const taken = new Date(typeof date === 'string'
              ? date.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3")
              : date);
            const timestamp = date && Number.isFinite(taken.getTime()) ? taken.toISOString() : null;
            const hasGps = Number(Number.isFinite(lat) && Number.isFinite(lng)
              && Math.abs(lat) <= 90 && Math.abs(lng) <= 180);
            let thumbFilename = null;

            // ONLY generate thumbnail if it has GPS (Huge optimization for large libraries)
            if (hasGps === 1) {
              try {
                let fileBuffer = await fs.promises.readFile(filePath);
                if (fileBuffer && fileBuffer.length > 0) {
                  // If it's HEIC, convert it to JPEG buffer first
                  if (ext === ".heic" || ext === ".heif") {
                    const outputBuffer = await heicConvert({
                      buffer: fileBuffer,
                      format: 'JPEG',
                      quality: 1
                    });
                    fileBuffer = Buffer.from(outputBuffer);
                  }

                  thumbFilename = randomUUID()+'.jpg';
                  const thumbPath = path.join(THUMBS_DIR, thumbFilename);
                  await sharp(fileBuffer).rotate().resize(480, 360, { fit: "cover" }).toFile(thumbPath);
                }
              } catch (err) {
                thumbFilename=null;
                console.error(`Error generating thumbnail for ${file}: ${err.message}`);
              }
            }

            db.prepare(`
              INSERT INTO photos (path, filename, latitude, longitude, timestamp, has_gps, thumbnail_path)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(filePath, file, lat, lng, timestamp, hasGps, thumbFilename);
            addedCount++;
          } catch (fileError) {
            console.error(`Unexpected error processing file ${filePath}:`, fileError);
          }
        }
        console.log(`Directory ${item.dir}: Processed ${item.files.length} images, added ${addedCount} new ones.`);
      }
      lastScanTime = new Date().toISOString();
      console.log(`Scan complete. Added ${addedCount} photos.`);
    } catch (error) {
      console.error("Scan error:", error);
    } finally {
      isScanning = false;
    }
  };

  // Start background scan every 5 minutes
  setInterval(performScan, 5 * 60 * 1000);
  // Run initial scan on startup
  performScan();

  // API: Get scan status
  app.get("/api/scan-status", (req, res) => {
    res.json({ 
      isScanning, 
      lastScanTime,
      currentScanTotal,
      currentScanProcessed
    });
  });

  // API: Manual trigger (still useful)
  app.post("/api/scan", async (req, res) => {
    if (isScanning) {
      return res.status(409).json({ error: "Scan already in progress" });
    }
    performScan(); // Trigger in background
    res.json({ success: true, message: "Scan started" });
  });

  // API: Update photo location (Manual)
  app.post("/api/photos/:id/location", (req, res) => {
    const { id } = req.params;
    const { latitude, longitude } = req.body;
    db.prepare("UPDATE photos SET latitude = ?, longitude = ?, has_gps = 1 WHERE id = ?")
      .run(latitude, longitude, id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
