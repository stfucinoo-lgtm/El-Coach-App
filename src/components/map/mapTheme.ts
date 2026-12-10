import type * as maplibregl from 'maplibre-gl';

export const MAP_COLORS = {
  canvasDark: '#0B0F17',
  fogDark: '#0B0E14',
  fogStroke: '#475569',
  emeraldAccent: '#10B981',
  emeraldInk: '#04130D',
  cyanAccent: '#38BDF8',
  dangerRed: '#EF4444',
  dangerSoftText: '#FCA5A5',
  completedGreen: '#22C55E',
  white: '#FFFFFF',
  labelText: '#F8FAFC',
  markerBgDefault: '#141923',
  markerBgCompleted: '#13241B',
  markerBgCrossed: '#2A1215',
  markerLabelBg: 'rgba(11, 14, 20, 0.92)',
  markerLabelBorder: 'rgba(255, 255, 255, 0.18)',
  hudGlassBg: 'rgba(13, 18, 28, 0.88)',
  hudGlassBorder: 'rgba(255, 255, 255, 0.16)',
  vertexHandleBg: '#1E293B',
} as const;

export const MAP_FALLBACK_STYLE: maplibregl.StyleSpecification = {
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
