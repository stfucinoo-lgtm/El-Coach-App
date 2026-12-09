import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ArrowUpLeft, Compass, Crosshair, MapPin } from 'lucide-react';
import { PRESENCE_META, THREAT_META } from '../../data/seedData';
import { transformOpenFreeMapToGtaStyle } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MINI_ZONES_SOURCE = 'mini-zones-source';

interface OranLiveMiniMapProps {
  onOpenFullMap: () => void;
}

export function OranLiveMiniMap({ onOpenFullMap }: OranLiveMiniMapProps) {
  const {
    members,
    activeMember,
    districts,
    markers,
    updateMemberGpsLocation,
  } = useClub();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef<boolean>(false);
  const memberPinsRef = useRef<maplibregl.Marker[]>([]);
  const poiPinsRef = useRef<maplibregl.Marker[]>([]);

  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Initialize real interactive MapLibre GL mini-map centered on activeMember
  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;

    const initMiniMap = async () => {
      let styleObj: maplibregl.StyleSpecification;
      try {
        const res = await fetch('https://tiles.openfreemap.org/styles/dark');
        if (!res.ok) throw new Error('Style fetch failed');
        const rawStyle = (await res.json()) as Record<string, unknown>;
        styleObj = transformOpenFreeMapToGtaStyle(rawStyle, {
          showStreetNames: false,
        }) as unknown as maplibregl.StyleSpecification;
      } catch {
        styleObj = {
          version: 8,
          sources: {
            esriDark: {
              type: 'raster',
              tiles: [
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
              ],
              tileSize: 256,
              maxzoom: 16,
              attribution: '&copy; Esri &copy; OpenStreetMap',
            },
          },
          layers: [
            {
              id: 'esri-dark-base',
              type: 'raster',
              source: 'esriDark',
            },
          ],
        };
      }

      if (cancelled || !containerRef.current) return;

      maplibregl.setWorkerUrl(maplibreWorkerUrl);

      const initialCenter: [number, number] = [
        activeMember.location.lng,
        activeMember.location.lat,
      ];

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: styleObj,
        center: initialCenter,
        zoom: 14.3,
        minZoom: 3,
        maxZoom: 18.5,
        scrollZoom: false,
        attributionControl: false,
      });

      mapRef.current = map;

      map.on('load', () => {
        if (cancelled) return;
        if (!map.getSource(MINI_ZONES_SOURCE)) {
          map.addSource(MINI_ZONES_SOURCE, {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
        }
        if (!map.getLayer('mini-zones-fill')) {
          map.addLayer({
            id: 'mini-zones-fill',
            type: 'fill',
            source: MINI_ZONES_SOURCE,
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': 0.22,
            },
          });
        }
        if (!map.getLayer('mini-zones-line')) {
          map.addLayer({
            id: 'mini-zones-line',
            type: 'line',
            source: MINI_ZONES_SOURCE,
            paint: {
              'line-color': ['get', 'strokeColor'],
              'line-width': 1.5,
            },
          });
        }
        loadedRef.current = true;
        setMapReady(true);
      });
    };

    void initMiniMap();

    return () => {
      cancelled = true;
      loadedRef.current = false;
      memberPinsRef.current.forEach((m) => m.remove());
      poiPinsRef.current.forEach((m) => m.remove());
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Recenter smoothly when activeMember's coordinates change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    map.flyTo({
      center: [activeMember.location.lng, activeMember.location.lat],
      zoom: Math.max(map.getZoom(), 14.3),
      duration: 650,
    });
  }, [activeMember.id, activeMember.location.lat, activeMember.location.lng, mapReady]);

  // Sync districts polygons onto mini-map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const source = map.getSource(MINI_ZONES_SOURCE) as maplibregl.GeoJSONSource | undefined;
    if (!source) return;

    const features = districts
      .filter((d) => d.coordinates.length >= 3)
      .map((d) => {
        const ring: [number, number][] = d.coordinates.map(([lat, lng]) => [lng, lat]);
        ring.push(ring[0]);
        const threat = THREAT_META[d.threatLevel];
        return {
          type: 'Feature' as const,
          properties: {
            fillColor: d.crossedOut ? '#EF4444' : threat.strokeColor,
            strokeColor: d.crossedOut ? '#EF4444' : threat.strokeColor,
          },
          geometry: {
            type: 'Polygon' as const,
            coordinates: [ring],
          },
        };
      });

    source.setData({ type: 'FeatureCollection', features } as unknown as Parameters<
      maplibregl.GeoJSONSource['setData']
    >[0]);
  }, [districts, mapReady]);

  // Render live markers for POIs + all 3 members (active member rendered highest with locator halo)
  useEffect(() => {
    const map = mapRef.current;
    memberPinsRef.current.forEach((m) => m.remove());
    memberPinsRef.current = [];
    poiPinsRef.current.forEach((m) => m.remove());
    poiPinsRef.current = [];

    if (!map || !loadedRef.current) return;

    // 1. Place Markers (compact dots)
    for (const mk of markers) {
      const el = document.createElement('div');
      el.style.width = '8px';
      el.style.height = '8px';
      el.style.borderRadius = '9999px';
      el.style.background = mk.crossedOut ? '#EF4444' : '#E5A93C';
      el.style.border = '1.5px solid #0B0E14';
      el.style.boxShadow = '0 0 6px rgba(0,0,0,0.7)';
      const pin = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([mk.lng, mk.lat])
        .addTo(map);
      poiPinsRef.current.push(pin);
    }

    // 2. Members ordered so activeMember renders last (highest z-index)
    const ordered = [
      ...members.filter((m) => m.id !== activeMember.id),
      activeMember,
    ];

    for (const member of ordered) {
      const isMe = member.id === activeMember.id;
      const pMeta = PRESENCE_META[member.presence];
      const shortName = escapeHtml(member.name.split(' ')[0]);
      const label = isMe ? `أنت (${shortName})` : shortName;
      const size = isMe ? 32 : 24;

      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.pointerEvents = 'none';
      el.style.zIndex = isMe ? '20' : '10';

      el.innerHTML = `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
        ${
          isMe
            ? `<span style="position:absolute;inset:-6px;border-radius:9999px;border:2px solid ${member.accentColor};opacity:0.45;"></span>`
            : ''
        }
        <div style="width:${size}px;height:${size}px;border-radius:9999px;overflow:hidden;border:2px solid ${
          isMe ? member.accentColor : pMeta.dotColor
        };background:#11151E;box-shadow:0 3px 10px rgba(0,0,0,0.8);">
          <img src="${escapeHtml(member.avatarUrl)}" alt="${shortName}" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>
      <span style="margin-top:3px;padding:1px 6px;border-radius:9999px;background:${
        isMe ? 'rgba(229,169,60,0.95)' : 'rgba(11,14,20,0.92)'
      };color:${isMe ? '#0B0E14' : '#EDF1F7'};border:1px solid ${
        isMe ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.14)'
      };font-size:10px;font-weight:700;white-space:nowrap;">${label}</span>`;

      const pin = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([member.location.lng, member.location.lat])
        .addTo(map);
      memberPinsRef.current.push(pin);
    }
  }, [members, activeMember, markers, mapReady]);

  const handleLocateMeNow = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('المتصفح لا يدعم GPS — ثبّت موقعك من الخريطة الكاملة.');
      return;
    }
    setLocating(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        updateMemberGpsLocation(activeMember.id, lat, lng);
        if (mapRef.current && loadedRef.current) {
          mapRef.current.flyTo({
            center: [lng, lat],
            zoom: 15,
            duration: 700,
          });
        }
        setLocating(false);
        setGpsStatus(`تم تحديد موقعك (${lat.toFixed(3)}, ${lng.toFixed(3)})`);
      },
      () => {
        setLocating(false);
        setGpsStatus('يرجى السماح بالوصول للموقع أو التثبيت يدوياً من الخريطة.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  return (
    <section
      aria-label="خريطة وهران الحية المصغرة"
      className="relative rounded-3xl bg-[#0D131F] border border-white/12 overflow-hidden min-h-[245px] flex flex-col justify-between"
    >
      {/* Interactive Real MapLibre GL Canvas */}
      <div
        ref={containerRef}
        data-testid="oran-mini-map"
        className="gta-maplibre-container absolute inset-0 w-full h-full"
      />

      {/* Top Subtle Readability Gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#080B10]/85 via-[#080B10]/40 to-transparent"
      />

      {/* Bottom Subtle Readability Gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#080B10]/90 via-[#080B10]/45 to-transparent"
      />

      {/* Top Floating Controls */}
      <div className="relative z-10 pointer-events-none p-3.5 flex items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0B0E14]/80 backdrop-blur-md border border-white/12 text-xs font-bold text-[#EDF1F7]">
          <Compass className="w-3.5 h-3.5 text-[#E5A93C]" />
          <span>خريطة وهران الحية</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleLocateMeNow}
            disabled={locating}
            aria-label="تحديد موقعي الحالي على الخريطة المصغرة"
            className="min-h-[34px] px-3 rounded-full bg-[#0B0E14]/80 hover:bg-[#161E2E] backdrop-blur-md border border-white/15 text-[11px] font-semibold text-sky-300 flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <Crosshair className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? 'جاري التحديد...' : 'موقعي'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenFullMap}
            className="min-h-[34px] px-3 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shadow-sm"
          >
            <span>فتح الخريطة</span>
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Live Location Readout */}
      <div className="relative z-10 pointer-events-none p-3.5 space-y-1">
        {gpsStatus && (
          <div className="inline-block px-2.5 py-0.5 rounded-full bg-[#0B0E14]/85 border border-sky-400/35 text-[10px] text-sky-300">
            {gpsStatus}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#EDF1F7] font-medium truncate">
            <MapPin className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
            <span className="truncate">{activeMember.location.lorePlaceName}</span>
          </span>
          <span className="font-mono-nums text-[#94A3B8] shrink-0">
            {markers.length} أماكن · {districts.length} مناطق
          </span>
        </div>
      </div>
    </section>
  );
}
