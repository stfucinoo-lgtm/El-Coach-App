import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AlertTriangle,
  Check,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  Layers,
  LocateFixed,
  MapPin,
  Move,
  PenTool,
  Plus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  Type,
  Undo2,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  MARKER_CATALOG,
  resolveMarkerVisuals,
  SELECTABLE_MARKER_CATEGORIES,
} from '../../data/markerCatalog';
import { PRESENCE_META, THREAT_META } from '../../data/seedData';
import {
  computePlaceRatingStats,
  computePolygonCentroid,
  computeZoomMarkerScale,
  findNearestDistrictId,
  transformOpenFreeMapToGtaStyle,
} from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type {
  LoreEventMarker,
  MarkerCategory,
  MemberId,
  ThreatLevel,
} from '../../types/club';
import { EmptyState } from '../ui/StudioPrimitives';
import { MarkerCategoryPicker, MarkerGlyph } from './MarkerCategoryPicker';
import { MAP_COLORS, MAP_FALLBACK_STYLE } from './mapTheme';

const ORAN_CENTER_LNG_LAT: [number, number] = [-0.6355, 35.6915];

const ORAN_QUICK_PRESETS: {
  id: string;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}[] = [
  { id: 'all', label: 'كامل وهران', lat: 35.71, lng: -0.58, zoom: 11 },
  { id: 'bouamama', label: 'حي بوعمامة', lat: 35.6725, lng: -0.648, zoom: 15.5 },
  { id: 'center', label: 'وسط وهران', lat: 35.6975, lng: -0.6335, zoom: 15.5 },
  { id: 'biredjir', label: 'بئر الجير', lat: 35.712, lng: -0.578, zoom: 15.5 },
  { id: 'belgaid', label: 'بلقايد', lat: 35.7365, lng: -0.5335, zoom: 15 },
  { id: 'essenia', label: 'السانيا', lat: 35.647, lng: -0.624, zoom: 14.5 },
  { id: 'ainturck', label: 'عين الترك', lat: 35.741, lng: -0.752, zoom: 14.5 },
  { id: 'arzew', label: 'أرزيو', lat: 35.85, lng: -0.317, zoom: 13.5 },
];

const THREAT_OPTIONS: ThreatLevel[] = ['low', 'medium', 'high', 'critical'];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type InteractionMode =
  | 'browse'
  | 'pin_member'
  | 'add_marker'
  | 'draw_zone'
  | 'move_marker';

type InspectorTab = 'markers' | 'zones';

const ZONES_SOURCE_ID = 'coach-zones-source';
const DRAFT_ZONE_SOURCE_ID = 'coach-draft-zone-source';

interface SimpleGeoJsonFeature {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry:
    | { type: 'Polygon'; coordinates: [number, number][][] }
    | { type: 'LineString'; coordinates: [number, number][] };
}

interface SimpleGeoJsonCollection {
  type: 'FeatureCollection';
  features: SimpleGeoJsonFeature[];
}

function emptyFeatureCollection(): SimpleGeoJsonCollection {
  return { type: 'FeatureCollection', features: [] };
}

interface MarkerClusterGroup {
  key: string;
  lat: number;
  lng: number;
  items: LoreEventMarker[];
}

function clusterMarkersByScreenProximity(
  map: maplibregl.Map,
  items: LoreEventMarker[],
  zoom: number,
  selectedMarkerId: string | null
): MarkerClusterGroup[] {
  if (zoom >= 13.5 || items.length <= 1) {
    return items.map((m) => ({
      key: m.id,
      lat: m.lat,
      lng: m.lng,
      items: [m],
    }));
  }

  const thresholdPx = 46;
  const groups: {
    px: number;
    py: number;
    items: LoreEventMarker[];
  }[] = [];

  for (const item of items) {
    if (item.id === selectedMarkerId) {
      groups.push({ px: -99999, py: -99999, items: [item] });
      continue;
    }
    const projected = map.project([item.lng, item.lat]);
    const match = groups.find(
      (g) =>
        g.items[0].id !== selectedMarkerId &&
        Math.hypot(g.px - projected.x, g.py - projected.y) <= thresholdPx
    );
    if (match) {
      match.items.push(item);
      const count = match.items.length;
      match.px = (match.px * (count - 1) + projected.x) / count;
      match.py = (match.py * (count - 1) + projected.y) / count;
    } else {
      groups.push({ px: projected.x, py: projected.y, items: [item] });
    }
  }

  return groups.map((g, idx) => {
    const avgLat =
      g.items.reduce((sum, m) => sum + m.lat, 0) / g.items.length;
    const avgLng =
      g.items.reduce((sum, m) => sum + m.lng, 0) / g.items.length;
    return {
      key: g.items.length === 1 ? g.items[0].id : `cluster-${idx}-${g.items[0].id}`,
      lat: avgLat,
      lng: avgLng,
      items: g.items,
    };
  });
}

export function LoreMapSection() {
  const {
    members,
    activeMember,
    districts,
    markers,
    personalFogMode,
    setPersonalFogMode,
    toggleDistrictReveal,
    addDistrict,
    updateDistrict,
    deleteDistrict,
    toggleDistrictCrossedOut,
    toggleMarkerStatus,
    updateEventMarker,
    rateMapMarker,
    deleteEventMarker,
    toggleMarkerCrossedOut,
    addEventMarker,
    updateMemberManualLocation,
    updateMemberGpsLocation,
    focusedMapMarkerId,
    clearFocusedMapMarker,
    sendPlaceCardMessage,
    setActiveSection,
  } = useClub();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef<boolean>(false);

  const customMarkersRef = useRef<maplibregl.Marker[]>([]);
  const memberMarkersRef = useRef<maplibregl.Marker[]>([]);
  const vertexMarkersRef = useRef<maplibregl.Marker[]>([]);
  const draftVertexMarkersRef = useRef<maplibregl.Marker[]>([]);
  const crossMarkersRef = useRef<maplibregl.Marker[]>([]);

  const [currentZoom, setCurrentZoom] = useState<number>(13);
  const [activePresetId, setActivePresetId] = useState<string>('center');
  const [mapReady, setMapReady] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('markers');
  const [showDisplayOptions, setShowDisplayOptions] = useState<boolean>(false);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string | null>(
    districts[0]?.id ?? null
  );
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(
    markers[0]?.id ?? null
  );
  const [interactionMode, setInteractionMode] =
    useState<InteractionMode>('browse');
  const [showZonesOverlay, setShowZonesOverlay] = useState<boolean>(true);
  const [showStreetNames, setShowStreetNames] = useState<boolean>(false);
  const [editingZoneShape, setEditingZoneShape] = useState<boolean>(false);
  const [editingDistrictInfo, setEditingDistrictInfo] =
    useState<boolean>(false);
  const [editingMarkerInfo, setEditingMarkerInfo] = useState<boolean>(false);
  const [showInspectorSheet, setShowInspectorSheet] = useState<boolean>(false);
  const [mapFeedback, setMapFeedback] = useState<string | null>(null);
  const [ratingStars, setRatingStars] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [ratingNote, setRatingNote] = useState<string>('');

  // Drawing new flexible zone state
  const [draftZonePoints, setDraftZonePoints] = useState<[number, number][]>([]);
  const [draftNewZoneName, setDraftNewZoneName] = useState<string>('');
  const [draftNewZoneThreat, setDraftNewZoneThreat] =
    useState<ThreatLevel>('low');

  // Floating Add Marker form directly inside the map viewport
  const [pendingLatLng, setPendingLatLng] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [newMarkerTitle, setNewMarkerTitle] = useState<string>('');
  const [newMarkerCategory, setNewMarkerCategory] =
    useState<MarkerCategory>('cafe');
  const [newMarkerOwnerId, setNewMarkerOwnerId] = useState<MemberId>(
    activeMember.id
  );
  const [newMarkerDesc, setNewMarkerDesc] = useState<string>('');
  const [markerFilter, setMarkerFilter] = useState<MarkerCategory | 'all'>(
    'all'
  );

  const selectedDistrict = useMemo(
    () =>
      districts.find((d) => d.id === selectedDistrictId) ??
      districts[0] ??
      null,
    [districts, selectedDistrictId]
  );

  const selectedMarker = useMemo(
    () => markers.find((m) => m.id === selectedMarkerId) ?? null,
    [markers, selectedMarkerId]
  );

  const filteredMarkers = useMemo(
    () =>
      markerFilter === 'all'
        ? markers
        : markers.filter((m) => m.category === markerFilter),
    [markers, markerFilter]
  );

  const [draftDistrictName, setDraftDistrictName] = useState<string>(
    selectedDistrict?.loreName ?? ''
  );
  const [draftDistrictArea, setDraftDistrictArea] = useState<string>(
    selectedDistrict?.realAreaRef ?? ''
  );
  const [draftDistrictRisk, setDraftDistrictRisk] = useState<string>(
    selectedDistrict?.riskSummary ?? ''
  );

  const [draftMarkerTitle, setDraftMarkerTitle] = useState<string>(
    selectedMarker?.title ?? ''
  );
  const [draftMarkerCategory, setDraftMarkerCategory] =
    useState<MarkerCategory>(selectedMarker?.category ?? 'cafe');
  const [draftMarkerOwnerId, setDraftMarkerOwnerId] = useState<MemberId>(
    selectedMarker?.ownerId ?? activeMember.id
  );
  const [draftMarkerDesc, setDraftMarkerDesc] = useState<string>(
    selectedMarker?.description ?? ''
  );

  const zoomMetrics = useMemo(
    () => computeZoomMarkerScale(currentZoom),
    [currentZoom]
  );

  const selectDistrict = useCallback(
    (districtId: string) => {
      setSelectedDistrictId(districtId);
      setInspectorTab('zones');
      setEditingDistrictInfo(false);
      setShowInspectorSheet(true);
      const found = districts.find((d) => d.id === districtId);
      if (found) {
        setDraftDistrictName(found.loreName);
        setDraftDistrictArea(found.realAreaRef);
        setDraftDistrictRisk(found.riskSummary);
      }
    },
    [districts]
  );

  const selectMarker = useCallback(
    (markerId: string) => {
      setSelectedMarkerId(markerId);
      setInspectorTab('markers');
      setEditingMarkerInfo(false);
      setShowInspectorSheet(true);
      const found = markers.find((m) => m.id === markerId);
      if (found) {
        setDraftMarkerTitle(found.title);
        setDraftMarkerCategory(found.category);
        setDraftMarkerOwnerId(found.ownerId ?? activeMember.id);
        setDraftMarkerDesc(found.description);
        const existingRating = found.ratings?.[activeMember.id];
        setRatingStars(existingRating?.stars ?? 5);
        setRatingNote(existingRating?.note ?? '');
      }
    },
    [markers, activeMember.id]
  );

  useEffect(() => {
    if (!selectedMarker) return;
    const myRating = selectedMarker.ratings?.[activeMember.id];
    setRatingStars(myRating?.stars ?? 5);
    setRatingNote(myRating?.note ?? '');
  }, [selectedMarker?.id, activeMember.id]);

  useEffect(() => {
    if (!focusedMapMarkerId) return;
    const target = markers.find((m) => m.id === focusedMapMarkerId);
    if (!target) {
      clearFocusedMapMarker();
      return;
    }
    selectMarker(target.id);
    if (mapRef.current) {
      mapRef.current.jumpTo({ center: [target.lng, target.lat], zoom: 16 });
      setCurrentZoom(16);
    }
    clearFocusedMapMarker();
  }, [focusedMapMarkerId, markers, mapReady, selectMarker, clearFocusedMapMarker]);

  const isDistrictRevealed = useCallback(
    (districtId: string) => {
      const d = districts.find((item) => item.id === districtId);
      if (!d) return false;
      return personalFogMode
        ? d.revealedBy.includes(activeMember.id)
        : d.sharedRevealed;
    },
    [districts, personalFogMode, activeMember.id]
  );

  const mapClickHandlerRef = useRef<
    (lat: number, lng: number, clickedDistrictId?: string) => void
  >(() => {});

  mapClickHandlerRef.current = (
    lat: number,
    lng: number,
    clickedDistrictId?: string
  ) => {
    if (interactionMode === 'browse') {
      if (clickedDistrictId) {
        selectDistrict(clickedDistrictId);
      }
      return;
    }

    if (interactionMode === 'pin_member') {
      const nearestId = findNearestDistrictId(lat, lng, districts);
      const nearest = districts.find((d) => d.id === nearestId);
      updateMemberManualLocation(
        activeMember.id,
        lat,
        lng,
        nearestId,
        nearest ? `${nearest.loreName} · نقطة يدوية` : 'وهران · موقع محدد'
      );
      setInteractionMode('browse');
      setMapFeedback(`تم تثبيت موقع ${activeMember.name} على الخريطة.`);
      return;
    }

    if (interactionMode === 'add_marker') {
      setPendingLatLng({ lat, lng });
      setInteractionMode('browse');
      setMapFeedback(null);
      return;
    }

    if (interactionMode === 'move_marker' && selectedMarker) {
      updateEventMarker(selectedMarker.id, {
        lat: Math.round(lat * 100000) / 100000,
        lng: Math.round(lng * 100000) / 100000,
      });
      setInteractionMode('browse');
      setMapFeedback(`تم نقل «${selectedMarker.title}» إلى الموقع الجديد.`);
      return;
    }

    if (interactionMode === 'draw_zone') {
      setDraftZonePoints((prev) => [
        ...prev,
        [Math.round(lat * 100000) / 100000, Math.round(lng * 100000) / 100000],
      ]);
    }
  };

  const ensureOverlayLayers = useCallback((map: maplibregl.Map) => {
    if (!map.getSource(ZONES_SOURCE_ID)) {
      map.addSource(ZONES_SOURCE_ID, {
        type: 'geojson',
        data: emptyFeatureCollection(),
      });
    }
    if (!map.getLayer('coach-zones-fill')) {
      map.addLayer({
        id: 'coach-zones-fill',
        type: 'fill',
        source: ZONES_SOURCE_ID,
        paint: {
          'fill-color': ['get', 'fillColor'],
          'fill-opacity': ['get', 'fillOpacity'],
        },
      });
    }
    if (!map.getLayer('coach-zones-line-solid')) {
      map.addLayer({
        id: 'coach-zones-line-solid',
        type: 'line',
        source: ZONES_SOURCE_ID,
        filter: ['!=', ['get', 'isDashed'], true],
        paint: {
          'line-color': ['get', 'strokeColor'],
          'line-width': ['get', 'strokeWidth'],
        },
      });
    }
    if (!map.getLayer('coach-zones-line-dashed')) {
      map.addLayer({
        id: 'coach-zones-line-dashed',
        type: 'line',
        source: ZONES_SOURCE_ID,
        filter: ['==', ['get', 'isDashed'], true],
        paint: {
          'line-color': ['get', 'strokeColor'],
          'line-width': ['get', 'strokeWidth'],
          'line-dasharray': [3, 2],
        },
      });
    }

    if (!map.getSource(DRAFT_ZONE_SOURCE_ID)) {
      map.addSource(DRAFT_ZONE_SOURCE_ID, {
        type: 'geojson',
        data: emptyFeatureCollection(),
      });
    }
    if (!map.getLayer('coach-draft-zone-fill')) {
      map.addLayer({
        id: 'coach-draft-zone-fill',
        type: 'fill',
        source: DRAFT_ZONE_SOURCE_ID,
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
          'fill-color': MAP_COLORS.emeraldAccent,
          'fill-opacity': 0.22,
        },
      });
    }
    if (!map.getLayer('coach-draft-zone-line')) {
      map.addLayer({
        id: 'coach-draft-zone-line',
        type: 'line',
        source: DRAFT_ZONE_SOURCE_ID,
        paint: {
          'line-color': MAP_COLORS.emeraldAccent,
          'line-width': 2.5,
          'line-dasharray': [3, 2],
        },
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!mapContainerRef.current || mapRef.current) return;

    const initMap = async () => {
      let styleObj: maplibregl.StyleSpecification;
      try {
        const res = await fetch('https://tiles.openfreemap.org/styles/dark');
        if (!res.ok) throw new Error('Style fetch failed');
        const rawStyle = (await res.json()) as Record<string, unknown>;
        const transformed = transformOpenFreeMapToGtaStyle(rawStyle, {
          showStreetNames: true,
        }) as unknown as maplibregl.StyleSpecification;
        transformed.layers = transformed.layers.map(
          (layer: maplibregl.LayerSpecification) => {
            if (
              layer.id === 'highway_name_other' ||
              layer.id === 'highway_name_motorway'
            ) {
              return {
                ...layer,
                layout: {
                  ...(layer.layout ?? {}),
                  visibility: 'none',
                },
              } as maplibregl.LayerSpecification;
            }
            return layer;
          }
        );
        styleObj = transformed;
      } catch {
        styleObj = MAP_FALLBACK_STYLE;
      }

      if (cancelled || !mapContainerRef.current) return;

      maplibregl.setWorkerUrl(maplibreWorkerUrl);

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: styleObj,
        center: ORAN_CENTER_LNG_LAT,
        zoom: 13,
        minZoom: 3,
        maxZoom: 20,
        attributionControl: { compact: true },
      });

      mapRef.current = map;

      map.on('load', () => {
        if (cancelled) return;
        ensureOverlayLayers(map);
        mapLoadedRef.current = true;
        setMapReady(true);
      });

      map.on('zoom', () => {
        setCurrentZoom(Math.round(map.getZoom() * 10) / 10);
      });

      map.on('click', (ev: maplibregl.MapMouseEvent) => {
        let clickedDistrictId: string | undefined;
        if (map.getLayer('coach-zones-fill')) {
          const hits = map.queryRenderedFeatures(ev.point, {
            layers: ['coach-zones-fill'],
          });
          if (hits.length > 0) {
            clickedDistrictId = hits[0].properties?.id as string | undefined;
          }
        }
        mapClickHandlerRef.current(
          ev.lngLat.lat,
          ev.lngLat.lng,
          clickedDistrictId
        );
      });
    };

    void initMap();

    return () => {
      cancelled = true;
      mapLoadedRef.current = false;
      customMarkersRef.current.forEach((m) => m.remove());
      memberMarkersRef.current.forEach((m) => m.remove());
      vertexMarkersRef.current.forEach((m) => m.remove());
      draftVertexMarkersRef.current.forEach((m) => m.remove());
      crossMarkersRef.current.forEach((m) => m.remove());
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [ensureOverlayLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    for (const layerId of ['highway_name_other', 'highway_name_motorway']) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(
          layerId,
          'visibility',
          showStreetNames ? 'visible' : 'none'
        );
      }
    }
  }, [showStreetNames, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor =
      interactionMode === 'browse' ? 'grab' : 'crosshair';
  }, [interactionMode, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    ensureOverlayLayers(map);

    crossMarkersRef.current.forEach((m) => m.remove());
    crossMarkersRef.current = [];

    const source = map.getSource(ZONES_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!source) return;

    if (!showZonesOverlay) {
      source.setData(emptyFeatureCollection());
      return;
    }

    const features: SimpleGeoJsonFeature[] = [];

    for (const district of districts) {
      if (district.coordinates.length < 3) continue;
      const revealed = isDistrictRevealed(district.id);
      const threat = THREAT_META[district.threatLevel];
      const isSelected = selectedDistrict?.id === district.id;

      const ring: [number, number][] = district.coordinates.map(
        ([lat, lng]) => [lng, lat]
      );
      ring.push(ring[0]);

      features.push({
        type: 'Feature',
        properties: {
          id: district.id,
          fillColor: district.crossedOut
            ? MAP_COLORS.dangerRed
            : revealed
              ? threat.strokeColor
              : MAP_COLORS.fogDark,
          fillOpacity: district.crossedOut ? 0.18 : revealed ? 0.22 : 0.72,
          strokeColor: district.crossedOut
            ? MAP_COLORS.dangerRed
            : isSelected
              ? MAP_COLORS.white
              : revealed
                ? threat.strokeColor
                : MAP_COLORS.fogStroke,
          strokeWidth: isSelected ? 2.8 : 1.6,
          isDashed: Boolean(district.crossedOut || !revealed),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      });

      if (district.crossedOut) {
        const centroid = computePolygonCentroid(district.coordinates);
        const el = document.createElement('div');
        el.style.pointerEvents = 'none';
        el.innerHTML = `<div style="width:42px;height:42px;display:flex;align-items:center;justify-content:center;color:${MAP_COLORS.dangerRed};filter:drop-shadow(0 2px 6px rgba(0,0,0,0.85));">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
            <line x1="5" y1="5" x2="19" y2="19"></line>
            <line x1="19" y1="5" x2="5" y2="19"></line>
          </svg>
        </div>`;
        const crossMarker = new maplibregl.Marker({
          element: el,
          anchor: 'center',
        })
          .setLngLat([centroid.lng, centroid.lat])
          .addTo(map);
        crossMarkersRef.current.push(crossMarker);
      }
    }

    source.setData({ type: 'FeatureCollection', features } as unknown as Parameters<
      maplibregl.GeoJSONSource['setData']
    >[0]);
  }, [
    mapReady,
    districts,
    showZonesOverlay,
    selectedDistrict?.id,
    isDistrictRevealed,
    ensureOverlayLayers,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    vertexMarkersRef.current.forEach((m) => m.remove());
    vertexMarkersRef.current = [];

    if (
      !map ||
      !mapLoadedRef.current ||
      !editingZoneShape ||
      !selectedDistrict ||
      !showZonesOverlay
    ) {
      return;
    }

    const coords = selectedDistrict.coordinates;
    coords.forEach(([lat, lng], idx) => {
      const handleEl = document.createElement('div');
      handleEl.title = 'اسحب لتغيير شكل المنطقة · انقر مرتين لحذف الزاوية';
      handleEl.style.width = '18px';
      handleEl.style.height = '18px';
      handleEl.style.borderRadius = '9999px';
      handleEl.style.background = MAP_COLORS.emeraldAccent;
      handleEl.style.border = `2px solid ${MAP_COLORS.emeraldInk}`;
      handleEl.style.boxShadow = '0 0 0 2px rgba(16,185,129,0.45)';
      handleEl.style.cursor = 'move';

      const vertexMarker = new maplibregl.Marker({
        element: handleEl,
        draggable: true,
        anchor: 'center',
      })
        .setLngLat([lng, lat])
        .addTo(map);

      vertexMarker.on('dragend', () => {
        const pos = vertexMarker.getLngLat();
        const nextCoords = coords.map((pt, i): [number, number] =>
          i === idx
            ? [
                Math.round(pos.lat * 100000) / 100000,
                Math.round(pos.lng * 100000) / 100000,
              ]
            : pt
        );
        updateDistrict(selectedDistrict.id, { coordinates: nextCoords });
      });

      handleEl.addEventListener('dblclick', (ev) => {
        ev.stopPropagation();
        if (coords.length <= 3) {
          setMapFeedback('يجب أن تحتوي المنطقة على 3 نقاط على الأقل.');
          return;
        }
        const nextCoords = coords.filter((_, i) => i !== idx);
        updateDistrict(selectedDistrict.id, { coordinates: nextCoords });
      });

      vertexMarkersRef.current.push(vertexMarker);

      const next = coords[(idx + 1) % coords.length];
      const midLat = (lat + next[0]) / 2;
      const midLng = (lng + next[1]) / 2;
      const midEl = document.createElement('button');
      midEl.type = 'button';
      midEl.title = 'إضافة زاوية جديدة';
      midEl.textContent = '+';
      midEl.style.width = '18px';
      midEl.style.height = '18px';
      midEl.style.borderRadius = '9999px';
      midEl.style.background = MAP_COLORS.vertexHandleBg;
      midEl.style.border = `1.5px solid ${MAP_COLORS.cyanAccent}`;
      midEl.style.color = MAP_COLORS.cyanAccent;
      midEl.style.fontSize = '12px';
      midEl.style.lineHeight = '14px';
      midEl.style.fontWeight = '700';
      midEl.style.cursor = 'pointer';

      midEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const nextCoords = [...coords];
        nextCoords.splice(idx + 1, 0, [
          Math.round(midLat * 100000) / 100000,
          Math.round(midLng * 100000) / 100000,
        ]);
        updateDistrict(selectedDistrict.id, { coordinates: nextCoords });
      });

      const midMarker = new maplibregl.Marker({
        element: midEl,
        anchor: 'center',
      })
        .setLngLat([midLng, midLat])
        .addTo(map);
      vertexMarkersRef.current.push(midMarker);
    });
  }, [
    mapReady,
    editingZoneShape,
    selectedDistrict,
    showZonesOverlay,
    updateDistrict,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    draftVertexMarkersRef.current.forEach((m) => m.remove());
    draftVertexMarkersRef.current = [];

    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource(DRAFT_ZONE_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!source) return;

    if (interactionMode !== 'draw_zone' || draftZonePoints.length === 0) {
      source.setData(emptyFeatureCollection());
      return;
    }

    const features: SimpleGeoJsonFeature[] = [];
    if (draftZonePoints.length >= 3) {
      const ring: [number, number][] = draftZonePoints.map(([lat, lng]) => [
        lng,
        lat,
      ]);
      ring.push(ring[0]);
      features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    } else if (draftZonePoints.length >= 2) {
      features.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: draftZonePoints.map(([lat, lng]) => [lng, lat]),
        },
      });
    }
    source.setData({ type: 'FeatureCollection', features } as unknown as Parameters<
      maplibregl.GeoJSONSource['setData']
    >[0]);

    draftZonePoints.forEach(([lat, lng], idx) => {
      const el = document.createElement('div');
      el.style.width = '22px';
      el.style.height = '22px';
      el.style.borderRadius = '9999px';
      el.style.background = MAP_COLORS.emeraldAccent;
      el.style.color = MAP_COLORS.emeraldInk;
      el.style.fontSize = '12px';
      el.style.fontWeight = '800';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.style.border = `2px solid ${MAP_COLORS.emeraldInk}`;
      el.style.pointerEvents = 'none';
      el.textContent = String(idx + 1);
      const dm = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([lng, lat])
        .addTo(map);
      draftVertexMarkersRef.current.push(dm);
    });
  }, [mapReady, interactionMode, draftZonePoints]);

  // Render clustered or individual event markers
  useEffect(() => {
    const map = mapRef.current;
    customMarkersRef.current.forEach((m) => m.remove());
    customMarkersRef.current = [];

    if (!map || !mapLoadedRef.current) return;

    const { iconPx, showLabel } = zoomMetrics;
    const clusters = clusterMarkersByScreenProximity(
      map,
      filteredMarkers,
      currentZoom,
      selectedMarkerId
    );

    for (const group of clusters) {
      if (group.items.length > 1) {
        const el = document.createElement('button');
        el.type = 'button';
        el.setAttribute('aria-label', `مجموعة ${group.items.length} أماكن`);
        el.style.width = '38px';
        el.style.height = '38px';
        el.style.borderRadius = '9999px';
        el.style.background = MAP_COLORS.hudGlassBg;
        el.style.backdropFilter = 'blur(12px)';
        el.style.border = `2px solid ${MAP_COLORS.emeraldAccent}`;
        el.style.color = MAP_COLORS.white;
        el.style.fontSize = '13px';
        el.style.fontWeight = '800';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'center';
        el.style.boxShadow = '0 8px 20px rgba(0,0,0,0.65)';
        el.style.cursor = 'pointer';
        el.textContent = `+${group.items.length}`;

        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          map.easeTo({
            center: [group.lng, group.lat],
            zoom: Math.min(16, Math.max(14, currentZoom + 2)),
            duration: 300,
          });
        });

        const cm = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([group.lng, group.lat])
          .addTo(map);
        customMarkersRef.current.push(cm);
        continue;
      }

      const marker = group.items[0];
      const isSelected = marker.id === selectedMarkerId;
      const crossed = Boolean(marker.crossedOut);
      const completed = marker.status === 'completed';
      const visuals = resolveMarkerVisuals(
        marker.category,
        marker.ownerId,
        members
      );
      const accent = crossed
        ? MAP_COLORS.dangerRed
        : completed
          ? MAP_COLORS.completedGreen
          : visuals.color;
      const bg = crossed
        ? MAP_COLORS.markerBgCrossed
        : completed
          ? MAP_COLORS.markerBgCompleted
          : MAP_COLORS.markerBgDefault;
      const svgInner = crossed
        ? '<line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'
        : visuals.svgPath;

      const svgSize = Math.max(14, Math.round(iconPx * 0.54));
      const boxRadius = Math.max(8, Math.round(iconPx * 0.25));
      const showTitle = (showLabel && currentZoom >= 13.2) || isSelected;

      const el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-label', `مؤشر: ${marker.title}`);
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.background = 'transparent';
      el.style.border = 'none';
      el.style.padding = '0';
      el.style.cursor = 'pointer';
      el.style.zIndex = isSelected ? '30' : '15';

      el.innerHTML = `<div data-testid="marker-icon-box" style="width:${iconPx}px;height:${iconPx}px;border-radius:${boxRadius}px;background:${bg};border:2px solid ${
        isSelected ? MAP_COLORS.white : accent
      };color:${accent};display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.7);${
        isSelected
          ? 'outline:2px solid rgba(255,255,255,0.45);transform:scale(1.08);'
          : ''
      }transition:all 150ms ease;">
        <svg width="${svgSize}" height="${svgSize}" viewBox="0 0 24 24">${svgInner}</svg>
      </div>
      ${
        showTitle
          ? `<span style="margin-top:4px;padding:2px 8px;border-radius:8px;background:${MAP_COLORS.markerLabelBg};border:1px solid ${
              isSelected ? accent : MAP_COLORS.markerLabelBorder
            };color:${crossed ? MAP_COLORS.dangerSoftText : MAP_COLORS.labelText};font-size:12px;font-weight:600;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis;${
              crossed ? 'text-decoration:line-through;' : ''
            }">${escapeHtml(marker.title)}</span>`
          : ''
      }`;

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectMarker(marker.id);
      });

      const mm = new maplibregl.Marker({ element: el, anchor: 'top' })
        .setLngLat([marker.lng, marker.lat])
        .addTo(map);
      customMarkersRef.current.push(mm);
    }
  }, [
    mapReady,
    filteredMarkers,
    members,
    selectedMarkerId,
    zoomMetrics,
    currentZoom,
    selectMarker,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    memberMarkersRef.current.forEach((m) => m.remove());
    memberMarkersRef.current = [];

    if (!map || !mapLoadedRef.current) return;

    const avatarPx = Math.max(
      28,
      Math.min(46, Math.round(zoomMetrics.iconPx * 0.96))
    );
    const showName = currentZoom >= 12.2;

    for (const member of members) {
      const pMeta = PRESENCE_META[member.presence];
      const safeName = escapeHtml(member.name.split(' ')[0]);
      const safeStatus = escapeHtml(pMeta.label);

      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.pointerEvents = 'none';
      el.innerHTML = `<div style="width:${avatarPx}px;height:${avatarPx}px;border-radius:9999px;overflow:hidden;border:2.5px solid ${pMeta.dotColor};background:${MAP_COLORS.canvasDark};box-shadow:0 3px 10px rgba(0,0,0,0.75);">
        <img src="${escapeHtml(member.avatarUrl)}" alt="${safeName}" style="width:100%;height:100%;object-fit:cover;" />
      </div>
      ${
        showName
          ? `<span style="margin-top:3px;padding:1px 7px;border-radius:6px;background:${MAP_COLORS.markerLabelBg};border:1px solid ${MAP_COLORS.markerLabelBorder};color:${MAP_COLORS.labelText};font-size:12px;font-weight:600;white-space:nowrap;">${safeName} · ${safeStatus}</span>`
          : ''
      }`;

      const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([member.location.lng, member.location.lat])
        .addTo(map);
      memberMarkersRef.current.push(mk);
    }
  }, [mapReady, members, zoomMetrics.iconPx, currentZoom]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn({ duration: 250 });
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut({ duration: 250 });
  };

  const handleFlyTo = (
    lat: number,
    lng: number,
    zoom: number,
    presetId?: string
  ) => {
    mapRef.current?.jumpTo({ center: [lng, lat], zoom });
    setCurrentZoom(Math.round(zoom * 10) / 10);
    if (presetId) setActivePresetId(presetId);
  };

  const handlePlaceMarkerAtCenter = () => {
    const center = mapRef.current?.getCenter();
    const lat = center ? center.lat : 35.6915;
    const lng = center ? center.lng : -0.6355;
    setPendingLatLng({ lat, lng });
    setInteractionMode('browse');
    setMapFeedback(null);
  };

  const handleReadGps = () => {
    if (!('geolocation' in navigator)) {
      setMapFeedback(
        'خدمة GPS غير متوفرة هنا — استخدم «موقعي» وانقر على الخريطة.'
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateMemberGpsLocation(
          activeMember.id,
          pos.coords.latitude,
          pos.coords.longitude
        );
        handleFlyTo(pos.coords.latitude, pos.coords.longitude, 16);
        setMapFeedback(`تم تحديث موقع ${activeMember.name} عبر GPS بنجاح.`);
      },
      () => {
        setMapFeedback('تعذر الوصول للـ GPS الآن. اضغط «موقعي» ثم انقر على الخريطة.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleFinishDrawZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftZonePoints.length < 3) return;
    const name = draftNewZoneName.trim() || `منطقة ${districts.length + 1}`;
    const newId = addDistrict({
      loreName: name,
      threatLevel: draftNewZoneThreat,
      coordinates: draftZonePoints,
    });
    setSelectedDistrictId(newId);
    setInspectorTab('zones');
    setDraftDistrictName(name);
    setDraftDistrictArea('منطقة مخصصة في ولاية وهران');
    setDraftDistrictRisk('منطقة مرسومة يدوياً وقابلة للتعديل.');
    setDraftZonePoints([]);
    setDraftNewZoneName('');
    setInteractionMode('browse');
    setEditingZoneShape(false);
    setMapFeedback(`تم إنشاء المنطقة «${name}» بنجاح.`);
  };

  const handleAddMarkerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingLatLng) return;
    const visuals = resolveMarkerVisuals(
      newMarkerCategory,
      newMarkerOwnerId,
      members
    );
    const resolvedTitle =
      newMarkerTitle.trim() ||
      (newMarkerCategory === 'home' ? visuals.label : '');
    if (!resolvedTitle) return;

    const desc =
      newMarkerDesc.trim() || `${visuals.label} مضاف على خريطة ولاية وهران.`;
    const nearestDistrictId = findNearestDistrictId(
      pendingLatLng.lat,
      pendingLatLng.lng,
      districts
    );
    const createdId = addEventMarker({
      title: resolvedTitle,
      category: newMarkerCategory,
      ownerId: newMarkerCategory === 'home' ? newMarkerOwnerId : undefined,
      districtId: nearestDistrictId,
      description: desc,
      rewardPoints: 2,
      lat: pendingLatLng.lat,
      lng: pendingLatLng.lng,
    });
    mapRef.current?.easeTo({
      center: [pendingLatLng.lng, pendingLatLng.lat],
      duration: 250,
    });
    setSelectedMarkerId(createdId);
    setInspectorTab('markers');
    setShowInspectorSheet(true);
    setMarkerFilter('all');
    setDraftMarkerTitle(resolvedTitle);
    setDraftMarkerCategory(newMarkerCategory);
    setDraftMarkerOwnerId(newMarkerOwnerId);
    setDraftMarkerDesc(desc);
    setEditingMarkerInfo(false);
    setNewMarkerTitle('');
    setNewMarkerDesc('');
    setPendingLatLng(null);
    setMapFeedback(`تمت إضافة «${resolvedTitle}» على الخريطة.`);
  };

  const handleSaveDistrictEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDistrict) return;
    updateDistrict(selectedDistrict.id, {
      loreName: draftDistrictName.trim() || selectedDistrict.loreName,
      realAreaRef: draftDistrictArea.trim() || selectedDistrict.realAreaRef,
      riskSummary: draftDistrictRisk.trim() || selectedDistrict.riskSummary,
    });
    setEditingDistrictInfo(false);
    setMapFeedback('تم حفظ تعديلات المنطقة.');
  };

  const handleDeleteSelectedDistrict = () => {
    if (!selectedDistrict) return;
    const deletedName = selectedDistrict.loreName;
    const remaining = districts.filter((d) => d.id !== selectedDistrict.id);
    deleteDistrict(selectedDistrict.id);
    setEditingZoneShape(false);
    setEditingDistrictInfo(false);
    setSelectedDistrictId(remaining[0]?.id ?? null);
    setMapFeedback(`تم مسح المنطقة «${deletedName}».`);
  };

  const handleSaveMarkerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMarker) return;
    updateEventMarker(selectedMarker.id, {
      title: draftMarkerTitle.trim() || selectedMarker.title,
      category: draftMarkerCategory,
      ownerId: draftMarkerCategory === 'home' ? draftMarkerOwnerId : undefined,
      description: draftMarkerDesc.trim() || selectedMarker.description,
    });
    setEditingMarkerInfo(false);
    setMapFeedback('تم تحديث تفاصيل المكان.');
  };

  const handleDeleteSelectedMarker = () => {
    if (!selectedMarker) return;
    const deletedTitle = selectedMarker.title;
    const remaining = markers.filter((m) => m.id !== selectedMarker.id);
    deleteEventMarker(selectedMarker.id);
    setEditingMarkerInfo(false);
    setSelectedMarkerId(remaining[0]?.id ?? null);
    setMapFeedback(`تم حذف «${deletedTitle}».`);
  };

  const activeZoomReadout = `z${Math.round(currentZoom)}`;

  return (
    <div
      className="relative w-full h-[calc(100dvh-9rem)] sm:h-[calc(100dvh-6.25rem)] min-h-[500px] sm:rounded-[28px] overflow-hidden border border-[var(--border-strong)] shadow-[var(--card-shadow-hover)]"
      style={{ backgroundColor: MAP_COLORS.canvasDark }}
    >
      {/* Full-Bleed MapLibre Canvas */}
      <div
        ref={mapContainerRef}
        data-testid="oran-maplibre-map"
        className="gta-maplibre-container w-full h-full relative z-10"
      />

      {/* Top Floating Interactive Liquid Glass HUD */}
      <div className="absolute top-3 inset-x-3 z-20 flex flex-col gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Primary Map Action Glass Bar */}
          <div
            className="liquid-glass-sheen pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-[20px] sm:rounded-full backdrop-blur-2xl backdrop-saturate-150 p-1.5 shadow-2xl"
            style={{
              backgroundColor: MAP_COLORS.hudGlassBg,
              border: `1px solid ${MAP_COLORS.hudGlassBorder}`,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setPendingLatLng(null);
                const next =
                  interactionMode === 'add_marker' ? 'browse' : 'add_marker';
                setInteractionMode(next);
                setInspectorTab('markers');
                setShowInspectorSheet(false);
              }}
              className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
                interactionMode === 'add_marker'
                  ? 'bg-emerald-300 text-[#04130D]'
                  : 'bg-[#10B981] hover:bg-[#34D399] text-[#04130D]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>
                {interactionMode === 'add_marker' ? 'اختر موقعاً...' : 'إضافة مكان'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingLatLng(null);
                if (interactionMode === 'draw_zone') {
                  setInteractionMode('browse');
                  setDraftZonePoints([]);
                } else {
                  setShowZonesOverlay(true);
                  setEditingZoneShape(false);
                  setShowInspectorSheet(false);
                  setDraftZonePoints([]);
                  setInspectorTab('zones');
                  setInteractionMode('draw_zone');
                }
              }}
              className={`min-h-[40px] px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap ${
                interactionMode === 'draw_zone'
                  ? 'bg-[#10B981] text-[#04130D] border-emerald-300'
                  : 'bg-white/[0.08] border-emerald-400/35 text-emerald-300 hover:bg-white/[0.14]'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>{interactionMode === 'draw_zone' ? 'إلغاء الرسم' : 'رسم منطقة'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingLatLng(null);
                setShowInspectorSheet(false);
                const next =
                  interactionMode === 'pin_member' ? 'browse' : 'pin_member';
                setInteractionMode(next);
              }}
              className={`min-h-[40px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 border whitespace-nowrap ${
                interactionMode === 'pin_member'
                  ? 'bg-sky-400 text-[#04131D] border-sky-300 font-bold'
                  : 'bg-white/[0.08] border-white/15 text-slate-200 hover:border-emerald-400/50'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>{interactionMode === 'pin_member' ? 'انقر للتثبيت' : 'موقعي'}</span>
            </button>

            <button
              type="button"
              onClick={handleReadGps}
              aria-label="تحديث الموقع عبر GPS"
              className="min-h-[40px] px-3 rounded-full bg-white/[0.08] border border-white/15 hover:border-sky-400/50 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5 text-sky-400" />
              <span>GPS</span>
            </button>

            <button
              type="button"
              aria-expanded={showDisplayOptions}
              aria-label="خيارات العرض"
              onClick={() => setShowDisplayOptions((v) => !v)}
              className={`min-h-[40px] px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                showDisplayOptions
                  ? 'bg-white/18 border-emerald-400/60 text-emerald-300'
                  : 'bg-white/[0.08] border-white/15 text-slate-200 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">خيارات</span>
            </button>
          </div>

          {/* Floating Liquid Glass Inspector Toggle */}
          <button
            type="button"
            aria-expanded={showInspectorSheet}
            onClick={() => setShowInspectorSheet((v) => !v)}
            className={`liquid-glass-sheen pointer-events-auto min-h-[44px] px-4 rounded-full backdrop-blur-2xl backdrop-saturate-150 border shadow-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap ${
              showInspectorSheet
                ? 'bg-[#10B981] text-[#04130D] border-emerald-300'
                : 'text-white border-white/20 hover:border-emerald-400/60'
            }`}
            style={
              !showInspectorSheet
                ? { backgroundColor: MAP_COLORS.hudGlassBg }
                : undefined
            }
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span className="font-mono-nums tabular-nums">
              الأماكن ({markers.length}) · المناطق ({districts.length})
            </span>
          </button>
        </div>

        {/* Oran Area Presets Glass Strip (12px min, scrollable) */}
        <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
          {ORAN_QUICK_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  handleFlyTo(preset.lat, preset.lng, preset.zoom, preset.id)
                }
                className={`min-h-[36px] px-3.5 py-1 rounded-full backdrop-blur-xl text-xs font-medium whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#10B981] text-[#04130D] font-bold shadow-md'
                    : 'bg-[#0F1522]/82 text-slate-100 hover:text-white border border-white/15'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Collapsible Display Options Glass Popover */}
        {showDisplayOptions && (
          <div
            className="pointer-events-auto max-w-xl rounded-[20px] backdrop-blur-2xl px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 text-xs shadow-2xl"
            style={{
              backgroundColor: MAP_COLORS.hudGlassBg,
              border: `1px solid ${MAP_COLORS.hudGlassBorder}`,
            }}
          >
            <div className="inline-flex p-1 bg-white/[0.06] border border-white/12 rounded-full">
              <button
                type="button"
                onClick={() => setPersonalFogMode(false)}
                className={`min-h-[36px] px-3 rounded-full font-medium flex items-center gap-1.5 ${
                  !personalFogMode
                    ? 'bg-[#10B981] text-[#04130D] font-bold'
                    : 'text-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>ضباب مشترك</span>
              </button>
              <button
                type="button"
                onClick={() => setPersonalFogMode(true)}
                className={`min-h-[36px] px-3 rounded-full font-medium flex items-center gap-1.5 ${
                  personalFogMode
                    ? 'bg-[#10B981] text-[#04130D] font-bold'
                    : 'text-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>كشفي الخاص</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowZonesOverlay((v) => !v)}
              className={`min-h-[36px] px-3 rounded-full border flex items-center gap-1.5 ${
                showZonesOverlay
                  ? 'bg-white/14 border-emerald-400/50 text-white'
                  : 'bg-white/[0.06] border-white/12 text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>{showZonesOverlay ? 'إظهار المناطق' : 'خريطة صافية'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowStreetNames((v) => !v)}
              className={`min-h-[36px] px-3 rounded-full border flex items-center gap-1.5 ${
                showStreetNames
                  ? 'bg-white/14 border-emerald-400/50 text-emerald-300'
                  : 'bg-white/[0.06] border-white/12 text-slate-200'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>{showStreetNames ? 'إخفاء الشوارع' : 'أسماء الشوارع'}</span>
            </button>
          </div>
        )}

        {/* Single Prompt Slot (never overlapping multiple feedback banners) */}
        {interactionMode === 'draw_zone' ? (
          <form
            onSubmit={handleFinishDrawZone}
            className="pointer-events-auto max-w-2xl rounded-[20px] bg-[#0F1522]/92 backdrop-blur-2xl border border-emerald-400/45 p-3 flex flex-wrap items-center gap-2 shadow-2xl"
          >
            <span className="text-xs font-bold text-emerald-300 whitespace-nowrap font-mono-nums">
              انقر على الخريطة (النقاط: {draftZonePoints.length})
            </span>
            <input
              type="text"
              aria-label="اسم المنطقة الجديدة"
              value={draftNewZoneName}
              onChange={(e) => setDraftNewZoneName(e.target.value)}
              placeholder="اسم المنطقة (مثال: بلقايد)"
              className="flex-1 min-w-[150px] min-h-[40px] bg-[#090C12] border border-white/15 rounded-xl px-3 text-xs text-white outline-none"
            />
            <select
              aria-label="خطورة المنطقة الجديدة"
              value={draftNewZoneThreat}
              onChange={(e) =>
                setDraftNewZoneThreat(e.target.value as ThreatLevel)
              }
              className="min-h-[40px] bg-[#090C12] border border-white/15 rounded-xl px-2.5 text-xs text-white outline-none"
            >
              {THREAT_OPTIONS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {THREAT_META[lvl].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={draftZonePoints.length === 0}
              onClick={() => setDraftZonePoints((prev) => prev.slice(0, -1))}
              className="min-h-[40px] px-3 rounded-xl bg-white/[0.08] border border-white/15 text-xs text-slate-200 disabled:opacity-40 flex items-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>تراجع</span>
            </button>
            <button
              type="submit"
              disabled={draftZonePoints.length < 3}
              className="min-h-[40px] px-4 rounded-xl bg-[#10B981] hover:bg-[#34D399] text-[#04130D] text-xs font-bold disabled:opacity-40 flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>حفظ</span>
            </button>
          </form>
        ) : interactionMode === 'add_marker' && !pendingLatLng ? (
          <div className="pointer-events-auto max-w-md rounded-[20px] bg-[#0F1522]/92 backdrop-blur-2xl border border-emerald-400/55 px-4 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-200">
              انقر على الخريطة لاختيار موقع المكان
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePlaceMarkerAtCenter}
                className="min-h-[36px] px-3.5 rounded-full bg-[#10B981] text-[#04130D] text-xs font-bold whitespace-nowrap"
              >
                في المنتصف
              </button>
              <button
                type="button"
                onClick={() => setInteractionMode('browse')}
                className="min-h-[36px] px-3 rounded-full bg-white/[0.08] text-xs text-slate-200"
              >
                إلغاء
              </button>
            </div>
          </div>
        ) : interactionMode === 'pin_member' || interactionMode === 'move_marker' ? (
          <div className="pointer-events-auto max-w-md rounded-[20px] bg-[#0F1522]/92 backdrop-blur-2xl border border-sky-400/50 px-4 py-2.5 shadow-xl flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sky-300">
              {interactionMode === 'pin_member'
                ? `انقر على الخريطة لتحديد موقع ${activeMember.name}`
                : 'انقر على الموقع الجديد لنقل المؤشر'}
            </span>
            <button
              type="button"
              onClick={() => setInteractionMode('browse')}
              className="min-h-[36px] px-3 rounded-full bg-white/[0.08] text-xs text-slate-200"
            >
              إلغاء
            </button>
          </div>
        ) : mapFeedback ? (
          <div className="pointer-events-auto max-w-md rounded-full bg-[#0F1522]/92 backdrop-blur-xl border border-emerald-400/45 px-4 py-2 text-xs text-emerald-200 flex items-center justify-between gap-3 shadow-lg">
            <span>{mapFeedback}</span>
            <button
              type="button"
              onClick={() => setMapFeedback(null)}
              className="text-slate-200 hover:text-white px-2 py-0.5 font-semibold"
            >
              إغلاق
            </button>
          </div>
        ) : null}
      </div>

      {/* Floating Add Marker Form */}
      {pendingLatLng && (
        <form
          onSubmit={handleAddMarkerSubmit}
          data-testid="floating-add-marker-form"
          className="animate-sheet-up absolute top-24 inset-x-3 z-30 max-w-lg mx-auto max-h-[72%] overflow-y-auto bg-[var(--bg-glass-strong)] backdrop-blur-2xl border border-[var(--accent-primary-border)] rounded-[24px] p-4 shadow-2xl space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold font-display text-[var(--accent-primary)]">
              إضافة مكان أو فعالية جديدة
            </h4>
            <button
              type="button"
              aria-label="إغلاق نموذج المؤشر"
              onClick={() => setPendingLatLng(null)}
              className="w-9 h-9 rounded-full btn-surface-pill flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <MarkerCategoryPicker
            value={newMarkerCategory}
            onChange={(cat) => {
              setNewMarkerCategory(cat);
              if (cat === 'home' && !newMarkerTitle.trim()) {
                const owner = members.find((m) => m.id === newMarkerOwnerId);
                if (owner) {
                  setNewMarkerTitle(`منزل ${owner.name.split(' ')[0]}`);
                }
              }
            }}
            ownerId={newMarkerOwnerId}
            onOwnerChange={(memberId) => {
              setNewMarkerOwnerId(memberId);
              const prevOwner = members.find((m) => m.id === newMarkerOwnerId);
              const nextOwner = members.find((m) => m.id === memberId);
              if (
                nextOwner &&
                (!newMarkerTitle.trim() ||
                  (prevOwner &&
                    newMarkerTitle.trim() ===
                      `منزل ${prevOwner.name.split(' ')[0]}`))
              ) {
                setNewMarkerTitle(`منزل ${nextOwner.name.split(' ')[0]}`);
              }
            }}
            members={members}
            compact
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="marker-title"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                اسم المكان
              </label>
              <input
                id="marker-title"
                type="text"
                autoFocus
                required={newMarkerCategory !== 'home'}
                value={newMarkerTitle}
                onChange={(e) => setNewMarkerTitle(e.target.value)}
                placeholder={`مثال: ${MARKER_CATALOG[newMarkerCategory].label} مميز`}
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="marker-desc"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                ملاحظة مختصرة
              </label>
              <input
                id="marker-desc"
                type="text"
                aria-label="ملاحظة المؤشر"
                value={newMarkerDesc}
                onChange={(e) => setNewMarkerDesc(e.target.value)}
                placeholder="وصف مختصر (اختياري)..."
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl btn-cta-emerald font-bold text-xs"
            >
              حفظ وإضافة على الخريطة
            </button>
            <button
              type="button"
              onClick={() => setPendingLatLng(null)}
              className="min-h-[44px] px-4 rounded-xl btn-surface-pill text-xs font-medium"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {/* Bottom Floating Liquid Glass Controls */}
      <div className="absolute bottom-7 sm:bottom-8 inset-x-3 z-20 flex items-end justify-between gap-3 pointer-events-none">
        <div
          className="pointer-events-auto hidden sm:flex items-center gap-3 rounded-full backdrop-blur-xl px-3.5 py-2 text-xs text-slate-200 shadow-lg"
          style={{
            backgroundColor: MAP_COLORS.hudGlassBg,
            border: `1px solid ${MAP_COLORS.hudGlassBorder}`,
          }}
        >
          <span className="text-emerald-400">● آمن</span>
          <span className="text-amber-400">● متوسط</span>
          <span className="text-orange-400">● مرتفع</span>
          <span className="text-rose-400">● خطير</span>
          <span className="text-rose-300 font-semibold">✕ مشطوب</span>
        </div>

        <div
          className="liquid-glass-sheen pointer-events-auto flex items-center gap-1 rounded-full backdrop-blur-2xl shadow-xl p-1 mr-auto"
          style={{
            backgroundColor: MAP_COLORS.hudGlassBg,
            border: `1px solid ${MAP_COLORS.hudGlassBorder}`,
          }}
        >
          <button
            type="button"
            aria-label="تكبير الخريطة"
            onClick={handleZoomIn}
            className="w-10 h-10 rounded-full hover:bg-white/12 flex items-center justify-center text-white hover:text-emerald-300"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="text-xs text-slate-100 font-mono-nums tabular-nums px-2 whitespace-nowrap">
            {activeZoomReadout}
          </span>
          <button
            type="button"
            aria-label="تصغير الخريطة"
            onClick={handleZoomOut}
            className="w-10 h-10 rounded-full hover:bg-white/12 flex items-center justify-center text-white hover:text-emerald-300"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Floating Glass Inspector Drawer / Mobile Slide-Up Bottom Sheet */}
      {showInspectorSheet && !pendingLatLng && interactionMode === 'browse' && (
        <aside
          aria-label="تفاصيل الأماكن والمناطق"
          className="animate-sheet-up absolute z-30 inset-x-0 bottom-0 max-h-[68%] xl:inset-x-auto xl:top-24 xl:left-3 xl:bottom-14 xl:w-[375px] xl:max-h-none rounded-t-[28px] xl:rounded-[24px] bg-[var(--bg-glass-strong)] backdrop-blur-2xl backdrop-saturate-150 border border-[var(--border-strong)] shadow-[var(--glass-shadow)] overflow-hidden flex flex-col"
        >
          <div
            aria-hidden="true"
            className="xl:hidden w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mt-2.5 shrink-0"
          />

          <div className="p-3 border-b border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
            <div className="flex-1 grid grid-cols-2 gap-1 rounded-full bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] p-1">
              <button
                type="button"
                onClick={() => setInspectorTab('markers')}
                className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${
                  inspectorTab === 'markers'
                    ? 'btn-cta-solid'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>الأماكن ({markers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('zones')}
                className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${
                  inspectorTab === 'zones'
                    ? 'btn-cta-solid'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>المناطق ({districts.length})</span>
              </button>
            </div>

            <button
              type="button"
              aria-label="إغلاق لوحة الخريطة"
              onClick={() => setShowInspectorSheet(false)}
              className="w-10 h-10 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 flex-1 overflow-y-auto space-y-4">
            {inspectorTab === 'markers' ? (
              markers.length === 0 ? (
                <EmptyState
                  icon={MapPin}
                  title="الخريطة جاهزة لأماكنكم"
                  description="أضف الملاعب، المطاعم، المقاهي، المحلات، مناطق الراحة أو منازلكم الخاصة."
                  action={
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInteractionMode('add_marker')}
                        className="min-h-[44px] px-4 rounded-xl btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>تحديد على الخريطة</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePlaceMarkerAtCenter}
                        className="min-h-[44px] px-4 rounded-xl btn-surface-pill text-xs font-semibold"
                      >
                        إضافة في المنتصف
                      </button>
                    </div>
                  }
                />
              ) : (
                <>
                  {selectedMarker && (
                    <div className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-[20px] p-3.5 space-y-3">
                      {editingMarkerInfo ? (
                        <form
                          onSubmit={handleSaveMarkerEdit}
                          className="space-y-2.5"
                        >
                          <input
                            type="text"
                            required
                            aria-label="عنوان المؤشر المعدل"
                            value={draftMarkerTitle}
                            onChange={(e) =>
                              setDraftMarkerTitle(e.target.value)
                            }
                            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
                          />
                          <MarkerCategoryPicker
                            value={draftMarkerCategory}
                            onChange={setDraftMarkerCategory}
                            ownerId={draftMarkerOwnerId}
                            onOwnerChange={setDraftMarkerOwnerId}
                            members={members}
                          />
                          <input
                            type="text"
                            aria-label="وصف المؤشر المعدل"
                            value={draftMarkerDesc}
                            onChange={(e) => setDraftMarkerDesc(e.target.value)}
                            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
                          />
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="flex-1 min-h-[44px] rounded-xl btn-cta-emerald text-xs font-bold"
                            >
                              حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMarkerInfo(false)}
                              className="min-h-[44px] px-4 rounded-xl btn-surface-pill text-xs font-medium"
                            >
                              إلغاء
                            </button>
                          </div>
                        </form>
                      ) : (
                        (() => {
                          const selVisuals = resolveMarkerVisuals(
                            selectedMarker.category,
                            selectedMarker.ownerId,
                            members
                          );
                          return (
                            <>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div
                                    className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border flex items-center justify-center shrink-0"
                                    style={{ borderColor: selVisuals.color }}
                                  >
                                    <MarkerGlyph
                                      category={selectedMarker.category}
                                      color={selVisuals.color}
                                      className="w-4 h-4"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <span
                                      className="text-xs font-semibold"
                                      style={{ color: selVisuals.color }}
                                    >
                                      {selVisuals.label} · {selectedMarker.timestamp}
                                    </span>
                                    <h4
                                      className={`text-sm font-bold mt-0.5 truncate ${
                                        selectedMarker.crossedOut
                                          ? 'line-through text-[var(--danger)]'
                                          : 'text-[var(--text-primary)]'
                                      }`}
                                    >
                                      {selectedMarker.title}
                                    </h4>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    aria-label="تحريك المؤشر"
                                    onClick={() => {
                                      setPendingLatLng(null);
                                      setInteractionMode('move_marker');
                                    }}
                                    className="w-9 h-9 rounded-xl btn-surface-pill hover:border-[var(--info)] text-[var(--info)] flex items-center justify-center"
                                  >
                                    <Move className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="تعديل المؤشر"
                                    onClick={() => {
                                      setDraftMarkerTitle(selectedMarker.title);
                                      setDraftMarkerCategory(
                                        selectedMarker.category
                                      );
                                      setDraftMarkerOwnerId(
                                        selectedMarker.ownerId ?? activeMember.id
                                      );
                                      setDraftMarkerDesc(
                                        selectedMarker.description
                                      );
                                      setEditingMarkerInfo(true);
                                    }}
                                    className="w-9 h-9 rounded-xl btn-surface-pill hover:border-[var(--accent-primary)] flex items-center justify-center"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="حذف المؤشر"
                                    onClick={handleDeleteSelectedMarker}
                                    className="w-9 h-9 rounded-xl btn-surface-pill hover:border-[var(--danger)] text-[var(--danger)] flex items-center justify-center"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                {selectedMarker.description}
                              </p>

                              {/* Trio Place Ratings & Short Notes */}
                              {(() => {
                                const stats = computePlaceRatingStats(selectedMarker.ratings);
                                return (
                                  <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-bold text-[var(--text-primary)]">
                                        تقييم وملاحظات الثلاثي
                                      </span>
                                      {stats.count > 0 ? (
                                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500 font-mono-nums">
                                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                          <span>{stats.average}</span>
                                          <span className="text-[11px] font-normal text-[var(--text-muted)]">
                                            ({stats.count})
                                          </span>
                                        </span>
                                      ) : (
                                        <span className="text-[11px] text-[var(--text-faint)]">
                                          لا توجد تقييمات بعد
                                        </span>
                                      )}
                                    </div>

                                    {stats.entries.length > 0 && (
                                      <div className="space-y-1.5">
                                        {stats.entries.map((entry) => {
                                          const rMember = members.find(
                                            (m) => m.id === entry.memberId
                                          );
                                          return (
                                            <div
                                              key={entry.memberId}
                                              className="rounded-xl bg-[var(--bg-surface-soft)] px-2.5 py-2 text-xs space-y-0.5"
                                            >
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-[var(--text-primary)]">
                                                  {rMember?.name ?? entry.memberId}
                                                </span>
                                                <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono-nums font-bold">
                                                  {Array.from({ length: entry.stars }).map((_, idx) => (
                                                    <Star
                                                      key={idx}
                                                      className="w-3 h-3 fill-amber-400 text-amber-400"
                                                    />
                                                  ))}
                                                </span>
                                              </div>
                                              {entry.note && (
                                                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                                                  {entry.note}
                                                </p>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                    <form
                                      onSubmit={(ev) => {
                                        ev.preventDefault();
                                        rateMapMarker(
                                          selectedMarker.id,
                                          ratingStars,
                                          ratingNote
                                        );
                                        setMapFeedback('تم حفظ تقييمك للمكان.');
                                      }}
                                      className="space-y-2 pt-1 border-t border-[var(--border-subtle)]"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                                          تقييمك:
                                        </span>
                                        <div className="flex items-center gap-1">
                                          {([1, 2, 3, 4, 5] as const).map((starVal) => (
                                            <button
                                              key={starVal}
                                              type="button"
                                              onClick={() => setRatingStars(starVal)}
                                              aria-label={`${starVal} نجوم`}
                                              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-hover)]"
                                            >
                                              <Star
                                                className={`w-4 h-4 ${
                                                  starVal <= ratingStars
                                                    ? 'fill-amber-400 text-amber-400'
                                                    : 'text-[var(--text-faint)]'
                                                }`}
                                              />
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          maxLength={140}
                                          aria-label="ملاحظة قصيرة عن المكان"
                                          value={ratingNote}
                                          onChange={(e) => setRatingNote(e.target.value)}
                                          placeholder="أفضل توقيت، السعر، الجودة..."
                                          className="flex-1 min-w-0 min-h-[38px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-2.5 text-xs text-[var(--text-primary)] outline-none"
                                        />
                                        <button
                                          type="submit"
                                          className="min-h-[38px] px-3 rounded-xl btn-cta-emerald text-xs font-bold shrink-0"
                                        >
                                          حفظ
                                        </button>
                                      </div>
                                    </form>
                                  </div>
                                );
                              })()}

                              <div className="grid grid-cols-2 gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleMarkerStatus(selectedMarker.id)
                                  }
                                  className="min-h-[44px] px-3 rounded-xl btn-surface-pill text-xs font-semibold"
                                >
                                  {selectedMarker.status === 'completed'
                                    ? 'إعادة فتح'
                                    : 'تمت الزيارة'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleMarkerCrossedOut(selectedMarker.id)
                                  }
                                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 ${
                                    selectedMarker.crossedOut
                                      ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                                      : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                                  }`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>
                                    {selectedMarker.crossedOut
                                      ? 'إلغاء الشطب'
                                      : 'شطب X'}
                                  </span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  sendPlaceCardMessage(selectedMarker);
                                  setMapFeedback(`تمت مشاركة «${selectedMarker.title}» في الدردشة.`);
                                  setActiveSection('comms');
                                }}
                                className="w-full min-h-[40px] px-3 rounded-xl btn-surface-pill border-[var(--accent-primary-border)] text-[var(--accent-primary)] text-xs font-bold flex items-center justify-center gap-1.5"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                                <span>إرسال الموقع في الدردشة للاتفاق على اللقاء</span>
                              </button>
                            </>
                          );
                        })()
                      )}
                    </div>
                  )}

                  {markers.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      <button
                        type="button"
                        onClick={() => setMarkerFilter('all')}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                          markerFilter === 'all'
                            ? 'btn-cta-solid border-transparent'
                            : 'btn-surface-pill'
                        }`}
                      >
                        الكل ({markers.length})
                      </button>
                      {SELECTABLE_MARKER_CATEGORIES.filter((cat) =>
                        markers.some((m) => m.category === cat.id)
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setMarkerFilter(cat.id)}
                          className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium whitespace-nowrap flex items-center gap-1.5 ${
                            markerFilter === cat.id
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                              : 'btn-surface-pill'
                          }`}
                          style={
                            markerFilter === cat.id
                              ? { borderColor: cat.color }
                              : undefined
                          }
                        >
                          <MarkerGlyph
                            category={cat.id}
                            color={cat.color}
                            className="w-3.5 h-3.5"
                          />
                          <span>{cat.pluralLabel}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {filteredMarkers.map((mk) => {
                      const mkVisuals = resolveMarkerVisuals(
                        mk.category,
                        mk.ownerId,
                        members
                      );
                      const stats = computePlaceRatingStats(mk.ratings);
                      return (
                        <button
                          key={mk.id}
                          type="button"
                          onClick={() => {
                            selectMarker(mk.id);
                            handleFlyTo(
                              mk.lat,
                              mk.lng,
                              Math.max(15.5, currentZoom)
                            );
                          }}
                          className={`w-full min-h-[44px] text-right px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                            mk.id === selectedMarkerId
                              ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--text-primary)] font-semibold'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <MarkerGlyph
                              category={mk.category}
                              color={
                                mk.crossedOut
                                  ? MAP_COLORS.dangerRed
                                  : mkVisuals.color
                              }
                              className="w-4 h-4 shrink-0"
                            />
                            <span
                              className={`truncate ${
                                mk.crossedOut
                                  ? 'line-through text-[var(--danger)]'
                                  : ''
                              }`}
                            >
                              {mk.title}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs flex items-center gap-1.5 text-[var(--text-muted)]">
                            {stats.count > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono-nums font-bold">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {stats.average}
                              </span>
                            )}
                            {mk.crossedOut ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-[var(--danger)]" />
                            ) : (
                              mkVisuals.label
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )
            ) : !selectedDistrict ? (
              <EmptyState
                icon={PenTool}
                title="لا توجد مناطق مرسومة بعد"
                description="ارسم مناطق مخصصة على خريطة وهران وحدد مستواها أو عدّل زواياها بسهولة."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setShowZonesOverlay(true);
                      setDraftZonePoints([]);
                      setInteractionMode('draw_zone');
                    }}
                    className="min-h-[44px] px-4 rounded-xl btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <PenTool className="w-4 h-4" />
                    <span>رسم منطقة جديدة</span>
                  </button>
                }
              />
            ) : (
              <>
                <div className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-[20px] p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3
                        className={`text-sm font-bold font-display ${
                          selectedDistrict.crossedOut
                            ? 'line-through text-[var(--danger)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {selectedDistrict.loreName}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {selectedDistrict.realAreaRef}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="تعديل بيانات المنطقة"
                        onClick={() => {
                          setDraftDistrictName(selectedDistrict.loreName);
                          setDraftDistrictArea(selectedDistrict.realAreaRef);
                          setDraftDistrictRisk(selectedDistrict.riskSummary);
                          setEditingDistrictInfo((v) => !v);
                        }}
                        className="w-9 h-9 rounded-xl btn-surface-pill hover:border-[var(--accent-primary)] flex items-center justify-center"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="مسح المنطقة"
                        onClick={handleDeleteSelectedDistrict}
                        className="w-9 h-9 rounded-xl btn-surface-pill hover:border-[var(--danger)] text-[var(--danger)] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {THREAT_OPTIONS.map((lvl) => {
                      const meta = THREAT_META[lvl];
                      const active = selectedDistrict.threatLevel === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            updateDistrict(selectedDistrict.id, {
                              threatLevel: lvl,
                            })
                          }
                          className={`min-h-[38px] px-1 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                            active ? meta.badgeClass : 'btn-surface-pill'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>

                  {editingDistrictInfo ? (
                    <form
                      onSubmit={handleSaveDistrictEdit}
                      className="space-y-2"
                    >
                      <input
                        type="text"
                        required
                        aria-label="اسم المنطقة"
                        value={draftDistrictName}
                        onChange={(e) => setDraftDistrictName(e.target.value)}
                        className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
                      />
                      <input
                        type="text"
                        aria-label="وصف الموقع"
                        value={draftDistrictArea}
                        onChange={(e) => setDraftDistrictArea(e.target.value)}
                        className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
                      />
                      <textarea
                        rows={2}
                        aria-label="ملاحظات المنطقة"
                        value={draftDistrictRisk}
                        onChange={(e) => setDraftDistrictRisk(e.target.value)}
                        className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl p-2.5 text-xs text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="submit"
                        className="w-full min-h-[44px] rounded-xl btn-cta-emerald text-xs font-bold"
                      >
                        حفظ التعديلات
                      </button>
                    </form>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {selectedDistrict.riskSummary}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => {
                        setShowZonesOverlay(true);
                        setEditingZoneShape((v) => !v);
                      }}
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 ${
                        editingZoneShape
                          ? 'btn-cta-emerald border-transparent'
                          : 'btn-surface-pill'
                      }`}
                    >
                      <Move className="w-3.5 h-3.5" />
                      <span>{editingZoneShape ? 'إنهاء' : 'تعديل'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleDistrictReveal(selectedDistrict.id)}
                      className="min-h-[44px] px-2 rounded-xl btn-surface-pill text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      {isDistrictRevealed(selectedDistrict.id) ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>ضباب</span>
                        </>
                      ) : (
                        <>
                          <Compass className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                          <span>كشف</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleDistrictCrossedOut(selectedDistrict.id)
                      }
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 ${
                        selectedDistrict.crossedOut
                          ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                          : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                      }`}
                    >
                      {selectedDistrict.crossedOut ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>إلغاء X</span>
                        </>
                      ) : (
                        <>
                          <X className="w-3.5 h-3.5" />
                          <span>شطب X</span>
                        </>
                      )}
                    </button>
                  </div>

                  {editingZoneShape && (
                    <p className="text-xs font-medium text-[var(--accent-primary)] bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] rounded-xl px-3 py-2">
                      اسحب الدوائر الخضراء لتغيير الشكل، (+) لإضافة زاوية، أو انقر مرتين لحذفها.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {districts.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        selectDistrict(d.id);
                        handleFlyTo(d.centerLatLng.lat, d.centerLatLng.lng, 14.5);
                      }}
                      className={`w-full min-h-[44px] text-right px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        d.id === selectedDistrict.id
                          ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--text-primary)] font-semibold'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span
                        className={`truncate font-medium ${
                          d.crossedOut
                            ? 'line-through text-[var(--danger)]'
                            : ''
                        }`}
                      >
                        {d.loreName}
                      </span>
                      <span
                        className={`text-xs font-semibold ${THREAT_META[d.threatLevel].textClass}`}
                      >
                        {THREAT_META[d.threatLevel].label}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
