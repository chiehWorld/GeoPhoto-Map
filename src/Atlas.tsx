import { useState, useEffect, useMemo, useRef, ReactNode } from "react";
import {
  Aperture,
  Map,
  LayoutGrid,
  Settings2,
  RefreshCw,
  Search,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
  MapPin,
  ChevronLeft,
  ChevronRight,
  X,
  Plus,
  Folder,
  PanelLeft,
  Images,
  LocateFixed,
} from "lucide-react";
import PhotoMap from "./PhotoMap";
import { Photo, useLibrary } from "./library";

function Modal({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      {children}
    </dialog>
  );
}
function Folders({
  lib,
  close,
}: {
  lib: ReturnType<typeof useLibrary>;
  close: () => void;
}) {
  const [dirs, set] = useState(lib.data.dirs);
  const [path, type] = useState("");
  const next = path.trim() ? [...new Set([...dirs, path.trim()])] : dirs;
  return (
    <Modal close={close}>
      <section className="folders">
        <div className="row">
          <h2>Photo folders</h2>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        <p>
          {lib.data.total} indexed · {lib.data.photos.length} with GPS
        </p>
        <p>
          Enter paths on the server. Folders are scanned every five minutes.
          Removing a folder stops future scans and keeps indexed photos.
        </p>
        {dirs.map((d, i) => (
          <div key={i} className="row folder">
            <Folder />
            <span>{d}</span>
            <button
              aria-label={"Remove " + d}
              onClick={() => set(dirs.filter((_, j) => j !== i))}
            >
              <X />
            </button>
          </div>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            set(next);
            type("");
          }}
        >
          <input
            aria-label="Folder path"
            placeholder="Add folder path"
            value={path}
            onChange={(e) => type(e.target.value)}
          />
          <button aria-label="Add folder">
            <Plus />
          </button>
        </form>
        {lib.error}
        <button
          className="primary"
          disabled={!!lib.progress}
          onClick={async () => {
            if (await lib.scan(next)) close();
          }}
        >
          Save and scan
        </button>
      </section>
    </Modal>
  );
}
const date = (p: Photo) =>
  p.timestamp
    ? new Date(p.timestamp).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Undated";
export default function Atlas() {
  const lib = useLibrary();
  const [gallery, view] = useState(false),
    [hidden, hide] = useState(false),
    [settings, edit] = useState(false),
    [query, type] = useState(""),
    [asc, sort] = useState(false);
  const [selected, open] = useState<Photo | null>(null),
    [focus, locate] = useState<Photo | null>(null);
  const photos = useMemo(
    () =>
      (lib.photos ?? [])
        .filter((p) =>
          (p.filename + " " + date(p) + " " + p.timestamp)
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
        .sort(
          (a, b) =>
            (asc ? 1 : -1) *
            (a.timestamp ?? "").localeCompare(b.timestamp ?? ""),
        ),
    [lib.photos, query, asc],
  );
  const groups = useMemo(() => {
    const g = new globalThis.Map<string, Photo[]>();
    photos.forEach((p) => {
      const d = date(p);
      if (!g.has(d)) g.set(d, []);
      g.get(d).push(p);
    });
    return [...g];
  }, [photos]);
  const move = (n: number) =>
    open(
      photos[(photos.indexOf(selected) + n + photos.length) % photos.length],
    );
  function show(p: Photo) {
    view(false);
    locate({ ...p });
    open(null);
  }
  return (
    <>
      <header>
        <strong>
          <span>
            <Aperture />
          </span>
          GeoPhoto
        </strong>
        <nav>
          <button aria-pressed={!gallery} onClick={() => view(false)}>
            <Map />
            Map
          </button>
          <button aria-pressed={gallery} onClick={() => view(true)}>
            <LayoutGrid />
            Gallery
          </button>
        </nav>
        <div className="actions">
          <button
            title="Scan folders"
            aria-label="Scan folders"
            disabled={!!lib.progress}
            onClick={() => lib.scan()}
          >
            <RefreshCw className={lib.progress ? "spin" : ""} />
            <span>{lib.progress || "Scan"}</span>
          </button>
          <button
            disabled={!lib.data}
            aria-label="Photo folders"
            title="Photo folders"
            onClick={() => edit(true)}
          >
            <Settings2 />
          </button>
        </div>
      </header>
      <main className={gallery ? "gallery" : hidden ? "collapsed" : ""}>
        {(gallery || !hidden) && (
          <aside>
            <div className="tools">
              <div className="row">
                <h1>
                  Photos <small>{photos.length}</small>
                </h1>
                {lib.demo && (
                  <button
                    className="demo"
                    title="Sample photos with fictional dates and places. Set up your library."
                    onClick={() => edit(true)}
                  >
                    Demo library
                  </button>
                )}
                {!gallery && (
                  <button aria-label="Hide photos" onClick={() => hide(true)}>
                    <PanelLeft />
                  </button>
                )}
              </div>
              <div className="row">
                <label>
                  <Search />
                  <input
                    type="search"
                    placeholder="Search photos or dates"
                    value={query}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
                <button
                  className="sort"
                  title={asc ? "Oldest first" : "Newest first"}
                  aria-label="Reverse date order"
                  onClick={() => sort(!asc)}
                >
                  {asc ? <ArrowUpWideNarrow /> : <ArrowDownWideNarrow />}
                </button>
              </div>
            </div>
            <div className="scroll" key={query + asc}>
              {!photos.length && (
                <div className="empty">
                  <Images />
                  <p>
                    {!lib.data
                      ? "Loading library…"
                      : query
                        ? "No matching photos"
                        : "No GPS photos found"}
                  </p>
                  {lib.data && (
                    <button onClick={() => (query ? type("") : edit(true))}>
                      {query ? "Clear search" : "Manage folders"}
                    </button>
                  )}
                </div>
              )}
              {groups.map(([day, items]) => (
                <section key={day}>
                  <h3>
                    {day}
                    <span>
                      {items.length} {items.length === 1 ? "photo" : "photos"}
                    </span>
                  </h3>
                  <div className="grid">
                    {items.map((p) => (
                      <article key={p.id}>
                        <button className="tile" onClick={() => open(p)}>
                          <img loading="lazy" alt={p.filename} src={p.thumb} />
                        </button>
                        <button
                          className="pin"
                          title="Show on map"
                          aria-label={"Locate " + p.filename}
                          onClick={() => show(p)}
                        >
                          <LocateFixed />
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </aside>
        )}
        {!gallery && (
          <div className="map">
            <PhotoMap photos={photos} onOpen={open} focus={focus} />
            {hidden && (
              <button className="restore" onClick={() => hide(false)}>
                <PanelLeft /> Photos
              </button>
            )}
          </div>
        )}
      </main>
      {lib.error && <div role="alert">{lib.error}</div>}
      {settings && <Folders lib={lib} close={() => edit(false)} />}
      {selected && (
        <Modal close={() => open(null)}>
          <section
            className="viewer"
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") move(-1);
              if (e.key === "ArrowRight") move(1);
            }}
          >
            <img
              key={selected.id}
              src={selected.raw}
              alt={selected.filename}
              onError={(e) => {
                if (e.currentTarget.getAttribute("src") !== selected.thumb)
                  e.currentTarget.src = selected.thumb;
              }}
            />
            <button aria-label="Close" onClick={() => open(null)}>
              <X />
            </button>
            <button aria-label="Previous" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <button aria-label="Next" onClick={() => move(1)}>
              <ChevronRight />
            </button>
            <footer>
              <div>
                <b>{selected.filename}</b>
                <p>
                  {date(selected)} · {selected.latitude.toFixed(4)},{" "}
                  {selected.longitude.toFixed(4)}
                </p>
                {selected.path && <p className="path">{selected.path}</p>}
              </div>
              <button onClick={() => show(selected)}>
                <MapPin />
                Show on map
              </button>
            </footer>
          </section>
        </Modal>
      )}
    </>
  );
}
