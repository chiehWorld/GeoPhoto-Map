import { useEffect, useState, useCallback, memo } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  ScaleControl,
  useMap,
} from "react-leaflet";
import Cluster from "react-leaflet-cluster";
import L from "leaflet";
import { Layers, Maximize, Plus, Minus } from "lucide-react";
import MapResize from "./MapResize";
import type { Photo } from "./library";
import "./PhotoMap.css";
import { appendThumb } from "./thumbnail";
function icon(src: string, count = 1) {
  const box = document.createElement("div");
  box.dataset.src = src;
  appendThumb(box, src, count > 1 ? count + " photos" : "Photo");
  if (count > 1) {
    const badge = document.createElement("b");
    badge.textContent = String(count);
    box.append(badge);
  }
  return L.divIcon({
    html: box,
    className: "snapshot",
    iconSize: [64, 64],
    iconAnchor: [32, 69],
  });
}
function clusterIcon(group: {
  getAllChildMarkers(): L.Marker[];
  getChildCount(): number;
}) {
  const marker = group.getAllChildMarkers()[0];
  const html = (marker.options.icon as L.DivIcon).options.html as HTMLElement;
  return icon(html.dataset.src, group.getChildCount());
}
type Props = {
  photos: Photo[];
  onOpen: (p: Photo) => void;
  focus: Photo | null;
};
const Pins = memo(function Pins({ photos, onOpen }: Omit<Props, "focus">) {
  return (
    <Cluster
      chunkedLoading
      maxClusterRadius={76}
      iconCreateFunction={clusterIcon}
      showCoverageOnHover={false}
    >
      {photos.map((p) => (
        <Marker
          key={p.id}
          title={p.filename}
          alt={p.filename}
          position={[p.latitude, p.longitude]}
          icon={icon(p.thumb)}
          eventHandlers={{ click: () => onOpen(p) }}
        />
      ))}
    </Cluster>
  );
});
function isolate(el: HTMLDivElement | null) {
  if (el) L.DomEvent.disableClickPropagation(el);
}
function Controls({ photos, focus }: Omit<Props, "onOpen">) {
  const map = useMap();
  const [satellite, toggle] = useState(false);
  const fit = useCallback(() => {
    if (photos.length)
      map.fitBounds(
        photos.map((p) => [p.latitude, p.longitude]),
        { padding: [65, 80], maxZoom: 14, animate: false },
      );
  }, [photos, map]);
  useEffect(fit, [fit]);
  useEffect(() => {
    if (focus)
      map.setView([focus.latitude, focus.longitude], 16, { animate: false });
  }, [map, focus]);
  return (
    <>
      <MapResize />
      <ScaleControl imperial={false} />
      {satellite ? (
        <TileLayer
          key="sat"
          attribution="Tiles © Esri, Maxar, Earthstar Geographics"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        />
      ) : (
        <TileLayer
          key="road"
          attribution="Esri, HERE, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"
        />
      )}
      <div className="controls" ref={isolate}>
        <button
          title={satellite ? "Street map" : "Satellite"}
          onClick={() => toggle(!satellite)}
        >
          <Layers />
        </button>
        <button title="Fit all photos" onClick={fit}>
          <Maximize />
        </button>
        <div>
          <button title="Zoom in" onClick={() => map.zoomIn()}>
            <Plus />
          </button>
          <button title="Zoom out" onClick={() => map.zoomOut()}>
            <Minus />
          </button>
        </div>
      </div>
    </>
  );
}
export default function PhotoMap({ photos, onOpen, focus }: Props) {
  return (
    <MapContainer
      center={[46.5, 9]}
      zoom={6}
      minZoom={2}
      maxZoom={19}
      zoomControl={false}
      style={{ height: "100%" }}
    >
      <Controls photos={photos} focus={focus} />
      <Pins photos={photos} onOpen={onOpen} />
    </MapContainer>
  );
}
