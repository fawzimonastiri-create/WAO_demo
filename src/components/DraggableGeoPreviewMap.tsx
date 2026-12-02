import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface DraggableGeoPreviewMapProps {
  latitude: number;
  longitude: number;
  isAlertCentroid?: boolean;
  onCoordinatesChange: (lat: number, lng: number) => void;
}

export const DraggableGeoPreviewMap: React.FC<DraggableGeoPreviewMapProps> = ({
  latitude,
  longitude,
  isAlertCentroid = false,
  onCoordinatesChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const callbackRef = useRef(onCoordinatesChange);
  callbackRef.current = onCoordinatesChange;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: isAlertCentroid ? 10 : 14,
      minZoom: 6,
      maxZoom: 18,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter = 'grayscale(65%) brightness(1.04) contrast(0.94)';
    }

    const marker = L.marker([latitude, longitude], { draggable: true }).addTo(map);
    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      callbackRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      callbackRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });

    mapRef.current = map;
    markerRef.current = marker;

    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const color = isAlertCentroid ? '#ef4444' : '#10b981';
    marker.setIcon(
      L.divIcon({
        className: 'custom-draggable-pin',
        html: `
          <div style="position:relative; width:28px; height:28px; display:flex; align-items:center; justify-content:center; transform:translate(-50%,-50%); cursor:grab;">
            ${
              isAlertCentroid
                ? `<span style="position:absolute; width:100%; height:100%; border-radius:50%; background:${color}; opacity:0.45; animation:ping 1.5s infinite;"></span>`
                : ''
            }
            <div style="width:18px; height:18px; border-radius:50%; background:${color}; border:2.5px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      })
    );

    const cur = marker.getLatLng();
    if (Math.abs(cur.lat - latitude) > 1e-5 || Math.abs(cur.lng - longitude) > 1e-5) {
      marker.setLatLng([latitude, longitude]);
      map.setView([latitude, longitude], isAlertCentroid ? 10 : Math.max(map.getZoom(), 14));
    }
  }, [latitude, longitude, isAlertCentroid]);

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        className="w-full h-52 rounded-xl overflow-hidden border border-slate-700 z-0"
      />
      <div className="text-[11px] text-slate-400 flex items-center justify-between">
        <span>
          Déplacez le pointeur sur la carte ou cliquez pour ajuster les coordonnées manuellement.
        </span>
        <span className="font-mono text-slate-300">
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </span>
      </div>
    </div>
  );
};
