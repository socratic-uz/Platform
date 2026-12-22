import {
    state,
    MAP_CONTAINER_ID
} from './map-libre-state.js';

import {
    ensureSourcesAndLayers,
    syncAllSources,
    applyOverlayVisibility,
    fitToBounds
} from './map-libre-layers.js';

export async function applyMapTiltInternal(isEnabled, animate = true) {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return false;

    state.mapTiltEnabled = !!isEnabled;
    const nextPitch = state.mapTiltEnabled ? 60 : 0;
    state.map.easeTo({ pitch: nextPitch, duration: animate ? 260 : 0 });
    return state.mapTiltEnabled;
}

export async function setMapTiltEnabled(isEnabled) {
    return applyMapTiltInternal(!!isEnabled, false);
}

export async function toggleMapTilt() {
    return applyMapTiltInternal(!state.mapTiltEnabled, true);
}

function computeHaversineMeters(a, b) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(b[1] - a[1]);
    const dLon = toRad(b[0] - a[0]);
    const lat1 = toRad(a[1]);
    const lat2 = toRad(b[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

function formatRulerDistance(meters) {
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(2)} km`;
}

function updateRulerOverlay() {
    if (!state.map) return;
    const pts = state.rulerPoints || [];
    const features = pts.map((c) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: c }
    }));
    if (pts.length >= 2) {
        features.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: pts }
        });
    }
    const data = { type: 'FeatureCollection', features };
    if (!state.map.getSource('ruler-source')) {
        state.map.addSource('ruler-source', { type: 'geojson', data });
        state.map.addLayer({
            id: 'ruler-line',
            type: 'line',
            source: 'ruler-source',
            filter: ['==', '$type', 'LineString'],
            paint: { 'line-color': '#2563eb', 'line-width': 3, 'line-dasharray': [2, 2] }
        });
        state.map.addLayer({
            id: 'ruler-points',
            type: 'circle',
            source: 'ruler-source',
            filter: ['==', '$type', 'Point'],
            paint: { 'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-width': 2.5, 'circle-stroke-color': '#2563eb' }
        });
    } else {
        state.map.getSource('ruler-source').setData(data);
    }

    const container = state.map.getContainer();
    let badge = container.querySelector('aside[ruler-badge]');
    if (!state.rulerActive) {
        if (badge) badge.remove();
        return;
    }
    if (!badge) {
        badge = document.createElement('aside');
        badge.setAttribute('ruler-badge', '');
        container.appendChild(badge);
    }
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
        total += computeHaversineMeters(pts[i - 1], pts[i]);
    }
    badge.textContent = pts.length < 2 ? '0 m' : formatRulerDistance(total);
}

export async function toggleSatelliteLayer() {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return false;

    state.satelliteEnabled = !state.satelliteEnabled;
    const layerId = 'satellite-imagery';
    const sourceId = 'satellite-imagery';

    if (state.satelliteEnabled) {
        if (!state.map.getSource(sourceId)) {
            state.map.addSource(sourceId, {
                type: 'raster',
                tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
                tileSize: 256,
                attribution: '&copy; Esri World Imagery'
            });
        }
        if (!state.map.getLayer(layerId)) {
            const layers = state.map.getStyle()?.layers || [];
            const firstLabelOrOverlay = layers.find((l) =>
                l.id === 'zone-fill' ||
                l.id === '3d-buildings' ||
                l.type === 'line' ||
                l.type === 'symbol'
            );
            state.map.addLayer({
                id: layerId,
                type: 'raster',
                source: sourceId,
                paint: { 'raster-opacity': 0.94 }
            }, firstLabelOrOverlay?.id);
        } else {
            state.map.setLayoutProperty(layerId, 'visibility', 'visible');
        }
    } else {
        if (state.map.getLayer(layerId)) {
            state.map.setLayoutProperty(layerId, 'visibility', 'none');
        }
        const layers = state.map.getStyle()?.layers || [];
        for (const l of layers) {
            if (l.type === 'fill' && l.id !== 'zone-fill' && l.id !== 'country-fills' && l.id !== 'state-fills') {
                state.map.setLayoutProperty(l.id, 'visibility', 'visible');
            }
        }
    }
    applyOverlayVisibility();
    return state.satelliteEnabled;
}

export async function toggleRuler() {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return false;

    state.rulerActive = !state.rulerActive;
    const canvas = state.map.getCanvas();
    if (state.rulerActive) {
        state.rulerPoints = [];
        canvas.style.cursor = 'crosshair';
        if (!state.rulerClickHandler) {
            state.rulerClickHandler = (e) => {
                if (!state.rulerActive) return;
                state.rulerPoints = [...(state.rulerPoints || []), [e.lngLat.lng, e.lngLat.lat]];
                updateRulerOverlay();
            };
            state.map.on('click', state.rulerClickHandler);
        }
        updateRulerOverlay();
    } else {
        state.rulerPoints = [];
        canvas.style.cursor = '';
        updateRulerOverlay();
    }
    return state.rulerActive;
}



export function getFallbackStyle() {
    const isDark = typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
        return {
            version: 8,
            glyphs: "https://tiles.versatiles.org/assets/glyphs/{fontstack}/{range}.pbf",
            sources: {
                "dark-base": {
                    type: "raster",
                    tiles: [
                        "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
                    ],
                    tileSize: 256,
                    attribution: '&copy; <a href="https://www.esri.com">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors'
                },
                "dark-ref": {
                    type: "raster",
                    tiles: [
                        "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
                    ],
                    tileSize: 256
                }
            },
            layers: [
                {
                    id: "dark-base",
                    type: "raster",
                    source: "dark-base"
                },
                {
                    id: "dark-ref",
                    type: "raster",
                    source: "dark-ref"
                }
            ]
        };
    }
    return {
        version: 8,
        glyphs: "https://tiles.versatiles.org/assets/glyphs/{fontstack}/{range}.pbf",
        sources: {
            osm: {
                type: "raster",
                tiles: [
                    "https://a.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
                    "https://b.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
                    "https://c.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png"
                ],

                tileSize: 256,
                attribution: '&copy; OpenStreetMap France | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            }
        },
        layers: [
            {
                id: "osm",
                type: "raster",
                source: "osm"
            }
        ]
    };
}

let libraryLoadingPromise = null;

export function loadMapLibre() {
    if (window.maplibregl) return Promise.resolve();
    if (libraryLoadingPromise) return libraryLoadingPromise;

    libraryLoadingPromise = new Promise((resolve, reject) => {
        if (!document.querySelector('style[data-maplibre-css]') && !document.querySelector('link[href*="maplibre-gl.css"]')) {
            const style = document.createElement('style');
            style.setAttribute('data-maplibre-css', 'true');
            style.textContent = '@import url("https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css") layer(foundations);';
            document.head.appendChild(style);
        }

        const script = document.querySelector('script[src*="maplibre-gl.js"]');
        if (script) {
            if (window.maplibregl) {
                resolve();
            } else {
                script.addEventListener('load', resolve);
                script.addEventListener('error', reject);
            }
            return;
        }

        const newScript = document.createElement('script');
        newScript.src = 'https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js';
        newScript.async = true;
        newScript.onload = () => resolve();
        newScript.onerror = (err) => reject(err);
        document.body.appendChild(newScript);
    });

    return libraryLoadingPromise;
}

export async function ensureMap(styleUrl) {
    if (typeof document !== "undefined" && state.map && state.mapReady) {
        const container = document.getElementById(MAP_CONTAINER_ID)
            || document.querySelector("figure[map], .map-canvas");
        if (container && state.map.getContainer() === container && container.isConnected) {
            state.ensureMapLock = null;
            return state.map;
        }
    }
    if (state.ensureMapLock) {
        return await state.ensureMapLock;
    }
    state.ensureMapLock = ensureMapInternal(styleUrl);
    try {
        return await state.ensureMapLock;
    } finally {
        state.ensureMapLock = null;
    }
}

async function ensureMapInternal(styleUrl) {
    const container = document.getElementById(MAP_CONTAINER_ID)
        || document.querySelector("figure[map], .map-canvas");
    if (!container) {
        return null;
    }

    if (state.map && state.mapReady) {
        if (state.map.getContainer() === container && container.isConnected) {
            return state.map;
        } else {
            console.log("Map container changed or unmounted. Resetting map instance...");
            try {
                state.map.remove();
            } catch (e) { }
            state.map = null;
            state.mapReady = false;
            state.mapReadyPromise = null;
        }
    }

    if (state.mapReadyPromise) {
        try {
            await state.mapReadyPromise;
            if (state.map && state.map.getContainer() === container && container.isConnected) {
                return state.map;
            }
        } catch (e) {
            return null;
        }
    }

    if (!window.maplibregl?.Map) {
        try {
            await Promise.all([
                loadMapLibre(),
                loadMapboxDraw().catch(() => {})
            ]);
        } catch (loadError) {
            console.error("Failed to load MapLibre GL runtime dynamically:", loadError);
            return null;
        }
    }

    const containerAfterLoad = document.getElementById(MAP_CONTAINER_ID)
        || document.querySelector("figure[map], .map-canvas");
    if (!containerAfterLoad) {
        return null;
    }

    state.mapReadyPromise = new Promise((resolve, reject) => {
        const style = styleUrl ? styleUrl : getFallbackStyle();
        state.activeStyleUrl = typeof style === "string" ? style : "";
        console.log("Initializing MapLibre with style:", typeof style === 'string' ? style : 'inline object');

        let initResolved = false;
        const resolveReady = () => {
            if (initResolved) return;
            if (!state.map) return;

            initResolved = true;
            state.mapReady = true;

            const applyStyleAddons = () => {
                try {
                    if (state.map && typeof state.map.setPitch === 'function') {
                        state.map.setPitch(state.mapTiltEnabled ? 60 : 0);
                    }
                    if (state.map && typeof state.map.setProjection === 'function') {
                        state.map.setProjection({ type: 'globe' });
                    }
                    if (state.map && typeof state.map.setSky === 'function') {
                        state.map.setSky({
                            "sky-color": "#0b0b14",
                            "horizon-color": "#1a1a3e",
                            "fog-color": "#0b0b14",
                            "sky-horizon-blend": 0.5,
                            "horizon-fog-blend": 0.8,
                            "fog-ground-blend": 0.9,
                            "atmosphere-blend": [
                                "interpolate",
                                ["linear"],
                                ["zoom"],
                                0, 1.0,
                                6, 1.0,
                                10, 0.0
                            ]
                        });
                    }
                } catch (e) {
                    console.warn("Globe/Sky setup deferred:", e?.message || e);
                }
            };

            if (typeof state.map.isStyleLoaded === 'function' && state.map.isStyleLoaded()) {
                applyStyleAddons();
            } else {
                try {
                    state.map.once("idle", applyStyleAddons);
                } catch (e) {
                    applyStyleAddons();
                }
            }

            ensureSourcesAndLayers();
            resolve();
        };

        try {
            state.map = new window.maplibregl.Map({
                container: containerAfterLoad,
                style,
                center: [69.2401, 41.2995],
                zoom: 11,
                antialias: true,
                canvasContextAttributes: { antialias: true },
                pixelRatio: Math.max(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2),
                fadeDuration: 150,
                maxTileCacheSize: 64,
                pitchWithRotate: true,
                dragRotate: true,
                touchPitch: true,
                attributionControl: false
            });

            try {
                state.map.addControl(new window.maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');
            } catch (e) { }

            if (typeof document !== 'undefined' && !window.__socraticMapThemeObserver) {
                window.__socraticMapThemeObserver = new MutationObserver(() => {
                    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                    const nextStyle = isDark ? '/_content/Assets/maps/dark.json' : '/_content/Assets/maps/light.json';
                    if (state.activeStyleUrl !== nextStyle) {
                        setBaseMapStyle(nextStyle);
                    }
                });
                window.__socraticMapThemeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
            }

            state.map.on("load", () => {
                console.log("MapLibre 'load' event fired");
                resolveReady();
            });

            state.map.on("style.load", () => {
                console.log("MapLibre 'style.load' event fired");
                resolveReady();
            });

            state.map.on("styledata", () => {
                if (!state.mapReady && typeof state.map?.isStyleLoaded === "function" && state.map.isStyleLoaded()) {
                    resolveReady();
                }
            });

            state.map.on("error", (error) => {
                console.error("MapLibre error event:", error?.message || error);
            });

            setTimeout(() => {
                if (!initResolved && state.map) {
                    console.warn("MapLibre load timeout fallback triggered");
                    resolveReady();
                }
            }, 2000);

        } catch (initError) {
            console.error("MapLibre Map constructor error:", initError);
            reject(initError);
            return;
        }
    }).catch((error) => {
        state.mapReadyPromise = null;
        state.mapReady = false;
        console.error("Map initialization promise failed:", error);
        throw error;
    });

    try {
        await state.mapReadyPromise;
        console.log("Map successfully initialized, mapReady =", state.mapReady);
    } catch (error) {
        console.error("Failed to initialize map:", error);
    }

    return state.map;
}

export async function initializeMap(styleUrl) {
    const normalizedStyleUrl = String(styleUrl || "").trim();
    state.activeStyleUrl = normalizedStyleUrl;

    try {
        await ensureMap(normalizedStyleUrl || undefined);
        const isReady = state.map && state.mapReady;
        console.log("Map initialization result:", { isReady, mapReady: state.mapReady, hasMap: !!state.map });
        return isReady;
    } catch (error) {
        console.error("Failed to initialize map:", error);
        return false;
    }
}

export async function setBaseMapStyle(styleUrl) {
    const normalizedStyleUrl = String(styleUrl || "").trim();

    try {
        await ensureMap(normalizedStyleUrl || undefined);
        if (!state.map) {
            console.error("Map instance not initialized");
            return false;
        }

        if (state.activeStyleUrl === normalizedStyleUrl) {
            return true;
        }

        if (!state.mapReady && state.mapReadyPromise) {
            await state.mapReadyPromise;
        }

        const styleToApply = normalizedStyleUrl ? normalizedStyleUrl : getFallbackStyle();
        const applyTargetStyle = () => {
            try {
                state.map.setStyle(styleToApply);
                state.activeStyleUrl = normalizedStyleUrl;
                state.map.once("style.load", () => {
                    state.mapReady = true;
                    ensureSourcesAndLayers();
                    syncAllSources();
                    applyOverlayVisibility();
                    if (state.isPolygonDrawActive) { renderEditorGrid(); renderSmartZones(); refreshZoneMarkers(); }
                });
                console.log("Map style applied successfully", normalizedStyleUrl || "fallback OSM");
                return true;
            } catch (styleError) {
                console.error("Failed to apply style:", styleError);
                if (normalizedStyleUrl) {
                    try {
                        state.map.setStyle(getFallbackStyle());
                        state.activeStyleUrl = "";
                        state.map.once("style.load", () => {
                            state.mapReady = true;
                            ensureSourcesAndLayers();
                            syncAllSources();
                            applyOverlayVisibility();
                        });
                        console.log("Fallback style applied after error");
                    } catch (fallbackError) {
                        console.error("Fallback style also failed:", fallbackError);
                        return false;
                    }
                }
                return false;
            }
        };

        if (state.mapReady) {
            return applyTargetStyle();
        }

        state.map.once("load", () => {
            state.mapReady = true;
            applyTargetStyle();
        });

        return true;
    } catch (error) {
        console.error("Error in setBaseMapStyle:", error);
        return false;
    }
}

let drawLoadingPromise = null;
export function loadMapboxDraw() {
    if (window.MapboxDraw) return Promise.resolve();
    if (drawLoadingPromise) return drawLoadingPromise;

    drawLoadingPromise = new Promise((resolve, reject) => {
        if (!document.querySelector('style[data-mapbox-draw-css]') && !document.querySelector('link[href*="mapbox-gl-draw.css"]')) {
            const style = document.createElement('style');
            style.setAttribute('data-mapbox-draw-css', 'true');
            style.textContent = '@import url("https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-draw/v1.4.3/mapbox-gl-draw.css") layer(foundations);';
            document.head.appendChild(style);
        }

        const script = document.createElement('script');
        script.src = 'https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-draw/v1.4.3/mapbox-gl-draw.js';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = (err) => reject(err);
        document.body.appendChild(script);
    });

    return drawLoadingPromise;
}

function geojsonFeaturesToWkt(features) {
    if (!features || features.length === 0) return "";

    const polygons = [];
    for (const feature of features) {
        if (!feature || !feature.geometry) continue;
        const type = feature.geometry.type.toUpperCase();
        const coords = feature.geometry.coordinates;

        if (type === "POLYGON" && coords && coords.length > 0) {
            const rings = coords.map(ring => {
                if (!ring || ring.length === 0) return "";
                const pointsStr = ring.map(pt => {
                    if (!pt || pt.length < 2 || isNaN(pt[0]) || isNaN(pt[1])) return "";
                    return `${pt[0]} ${pt[1]}`;
                }).filter(s => s !== "").join(", ");
                return pointsStr ? "(" + pointsStr + ")" : "";
            }).filter(r => r !== "");
            if (rings.length > 0) {
                polygons.push(`(${rings.join(", ")})`);
            }
        }
    }

    if (polygons.length === 0) return "";
    if (polygons.length === 1) return `POLYGON${polygons[0]}`;
    return `MULTIPOLYGON(${polygons.join(", ")})`;
}

function wktToGeoJsonFeatures(wkt) {
    if (!wkt) return [];

    if (wkt.toUpperCase().includes("MULTIPOLYGON")) {
        const polyMatches = wkt.matchAll(/\(\s*\(\s*([^)]+)\s*\)\s*\)/gi);
        const features = [];
        for (const match of polyMatches) {
            const coordsStr = match[1];
            const coordinates = [
                coordsStr.split(',').map(ptStr => {
                    const parts = ptStr.trim().split(/\s+/);
                    const lng = parseFloat(parts[0]);
                    const lat = parseFloat(parts[1]);
                    if (isNaN(lng) || isNaN(lat)) return null;
                    return [lng, lat];
                }).filter(pt => pt !== null)
            ];
            if (coordinates[0] && coordinates[0].length > 0) {
                features.push({
                    type: "Feature",
                    geometry: { type: "Polygon", coordinates },
                    properties: {}
                });
            }
        }
        return features;
    } else {
        const match = wkt.match(/POLYGON\s*\(\s*\(?([^()]+)\)?\s*\)/i);
        if (!match) return [];

        const coordsStr = match[1];
        const coordinates = [
            coordsStr.split(',').map(ptStr => {
                const parts = ptStr.trim().split(/\s+/);
                const lng = parseFloat(parts[0]);
                const lat = parseFloat(parts[1]);
                if (isNaN(lng) || isNaN(lat)) return null;
                return [lng, lat];
            }).filter(pt => pt !== null)
        ];

        if (!coordinates[0] || coordinates[0].length === 0) return [];

        return [{
            type: "Feature",
            geometry: {
                type: "Polygon",
                coordinates: coordinates
            },
            properties: {}
        }];
    }
}

const EDITOR_ZONES_SOURCE = "editor-zones-source";
const EDITOR_ZONES_FILL = "editor-zones-fill";
const EDITOR_ZONES_LINE = "editor-zones-line";
const EDITOR_ZONES_SELECTED = "editor-zones-selected";
const EDITOR_GRID_SOURCE = "editor-grid-source";
const EDITOR_GRID_LINE = "editor-grid-line";
const EDITOR_SNAP_SOURCE = "editor-snap-source";
const EDITOR_SNAP_CIRCLE = "editor-snap-circle";
const ZONE_PALETTE = ["#22c55e", "#f97316", "#3b82f6", "#a855f7"];
const ZONE_LINE_PALETTE = ["#16a34a", "#ea580c", "#2563eb", "#9333ea"];

function haversineKm(c1, c2) {
    const toRad = (d) => (d * Math.PI) / 180.0;
    const dLat = toRad(c2[1] - c1[1]);
    const dLng = toRad(c2[0] - c1[0]);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(c1[1])) * Math.cos(toRad(c2[1])) * Math.sin(dLng / 2) ** 2;
    return 6371.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function offsetEastWestLngLat(center, deltaKm) {
    const latRad = (center[1] * Math.PI) / 180.0;
    const cosLat = Math.max(0.1, Math.abs(Math.cos(latRad)));
    const degLng = deltaKm / (111.32 * cosLat);
    return [Number((center[0] + degLng).toFixed(6)), center[1]];
}

function buildCircleRing(centerLng, centerLat, radiusKm, segments = 64) {
    const safeSegments = Math.max(8, segments);
    const safeRadius = Math.max(0.1, Number(radiusKm) || 2.0);
    const latRad = (centerLat * Math.PI) / 180.0;
    const degLat = safeRadius / 111.32;
    const cosLat = Math.max(0.1, Math.abs(Math.cos(latRad)));
    const degLng = safeRadius / (111.32 * cosLat);

    const ring = [];
    for (let i = 0; i <= safeSegments; i++) {
        const angle = (2.0 * Math.PI * (i % safeSegments)) / safeSegments;
        const lng = Number((centerLng + degLng * Math.cos(angle)).toFixed(6));
        const lat = Number((centerLat + degLat * Math.sin(angle)).toFixed(6));
        ring.push([lng, lat]);
    }
    return ring;
}

function detectCircleFromRing(ring) {
    if (!ring || ring.length < 16) return null;
    const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1)
        : ring;
    if (pts.length < 16) return null;

    let sumLng = 0, sumLat = 0;
    for (const p of pts) { sumLng += p[0]; sumLat += p[1]; }
    const center = [sumLng / pts.length, sumLat / pts.length];

    const dists = pts.map(p => haversineKm(center, p));
    const meanRadius = dists.reduce((a, b) => a + b, 0) / dists.length;
    if (meanRadius < 0.05) return null;

    const maxDev = Math.max(...dists.map(d => Math.abs(d - meanRadius)));
    if (maxDev / meanRadius > 0.08) return null;

    return {
        center: [Number(center[0].toFixed(6)), Number(center[1].toFixed(6))],
        radiusKm: Number(meanRadius.toFixed(2))
    };
}

function clearZoneMarkers() {
    if (state.zoneMarkers && state.zoneMarkers.length > 0) {
        for (const m of state.zoneMarkers) {
            try { m.remove(); } catch (e) { }
        }
    }
    state.zoneMarkers = [];
}

function removeEditorZoneLayers() {
    if (!state.map) return;
    if (state._editorZoneClickHandler) {
        try { state.map.off('click', EDITOR_ZONES_FILL, state._editorZoneClickHandler); } catch (e) { }
        state._editorZoneClickHandler = null;
    }
    if (state._gridMoveHandler) { try { state.map.off("moveend", state._gridMoveHandler); } catch (e) { } state._gridMoveHandler = null; }
    if (state._snapMouseMoveHandler) { try { state.map.off("mousemove", state._snapMouseMoveHandler); } catch (e) { } state._snapMouseMoveHandler = null; }
    for (const layerId of [EDITOR_SNAP_CIRCLE, EDITOR_ZONES_SELECTED, EDITOR_ZONES_LINE, EDITOR_ZONES_FILL, EDITOR_GRID_LINE]) {
        if (state.map.getLayer(layerId)) {
            try { state.map.removeLayer(layerId); } catch (e) { }
        }
    }
    if (state.map.getSource(EDITOR_SNAP_SOURCE)) { try { state.map.removeSource(EDITOR_SNAP_SOURCE); } catch (e) { } }
    if (state.map.getSource(EDITOR_GRID_SOURCE)) { try { state.map.removeSource(EDITOR_GRID_SOURCE); } catch (e) { } }
    if (state.map.getSource(EDITOR_ZONES_SOURCE)) {
        try { state.map.removeSource(EDITOR_ZONES_SOURCE); } catch (e) { }
    }
}

function ensureEditorZoneLayers() {
    if (!state.map) return;
    if (!state.map.getSource(EDITOR_ZONES_SOURCE)) {
        state.map.addSource(EDITOR_ZONES_SOURCE, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] }
        });
    }
    if (!state.map.getLayer(EDITOR_ZONES_FILL)) {
        state.map.addLayer({
            id: EDITOR_ZONES_FILL,
            type: "fill",
            source: EDITOR_ZONES_SOURCE,
            paint: {
                "fill-color": [
                    "coalesce",
                    ["get", "color"],
                    [
                        "match",
                        ["coalesce", ["get", "zoneIndex"], 0],
                        0, ZONE_PALETTE[0],
                        1, ZONE_PALETTE[1],
                        2, ZONE_PALETTE[2],
                        3, ZONE_PALETTE[3],
                        ZONE_PALETTE[1]
                    ]
                ],
                "fill-opacity": ["case", ["boolean", ["get", "isSelected"], false], 0.42, 0.28]
            }
        });
    }
    if (!state.map.getLayer(EDITOR_ZONES_LINE)) {
        state.map.addLayer({
            id: EDITOR_ZONES_LINE,
            type: "line",
            source: EDITOR_ZONES_SOURCE,
            paint: {
                "line-color": [
                    "coalesce",
                    ["get", "color"],
                    [
                        "match",
                        ["coalesce", ["get", "zoneIndex"], 0],
                        0, ZONE_LINE_PALETTE[0],
                        1, ZONE_LINE_PALETTE[1],
                        2, ZONE_LINE_PALETTE[2],
                        3, ZONE_LINE_PALETTE[3],
                        ZONE_LINE_PALETTE[1]
                    ]
                ],
                "line-width": 3
            }
        });
    }
    if (!state.map.getLayer(EDITOR_ZONES_SELECTED)) {
        state.map.addLayer({
            id: EDITOR_ZONES_SELECTED,
            type: "line",
            source: EDITOR_ZONES_SOURCE,
            filter: ["==", ["get", "isSelected"], true],
            paint: {
                "line-color": "#111827",
                "line-width": 2,
                "line-dasharray": [2, 2]
            }
        });
    }
    if (!state._editorZoneClickHandler) {
        state._editorZoneClickHandler = (e) => {
            if (!e.features || e.features.length === 0) return;
            const clickedId = e.features[0].properties?.zoneId;
            if (clickedId && clickedId !== state.selectedZoneId) {
                state.selectedZoneId = clickedId;
                renderSmartZones();
                refreshZoneMarkers();
                syncAllZonesToDotNet();
            }
        };
        state.map.on('click', EDITOR_ZONES_FILL, state._editorZoneClickHandler);
        state.map.on('mouseenter', EDITOR_ZONES_FILL, () => { if (state.map) state.map.getCanvas().style.cursor = 'pointer'; });
        state.map.on('mouseleave', EDITOR_ZONES_FILL, () => { if (state.map) state.map.getCanvas().style.cursor = ''; });
    }
}

function getSortedSmartZones() {
    return [...(state.smartZones || [])].sort((a, b) => a.outerRadiusKm - b.outerRadiusKm);
}

function renderSmartZones() {
    if (!state.map) return;
    ensureEditorZoneLayers();
    const sorted = getSortedSmartZones();
    const features = [...sorted].reverse().map((z) => {
        const idx = sorted.indexOf(z);
        const outerRing = buildCircleRing(z.center[0], z.center[1], z.outerRadiusKm, 64);
        const coordinates = z.kind === 'ring' && z.innerRadiusKm > 0.05 && z.innerRadiusKm < z.outerRadiusKm
            ? [outerRing, [...buildCircleRing(z.center[0], z.center[1], z.innerRadiusKm, 64)].reverse()]
            : [outerRing];
        return {
            type: "Feature",
            geometry: { type: "Polygon", coordinates },
            properties: {
                zoneId: z.id,
                zoneIndex: idx,
                color: z.color || ZONE_PALETTE[idx % ZONE_PALETTE.length],
                isSelected: z.id === state.selectedZoneId
            }
        };
    });
    const src = state.map.getSource(EDITOR_ZONES_SOURCE);
    if (src) {
        src.setData({ type: "FeatureCollection", features });
    }
}

function createHandleElement(label, bgColor, borderColor) {
    const el = document.createElement("div");
    el.style.cssText = "display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;background:" + bgColor + ";color:#111827;border:2px solid " + borderColor + ";box-shadow:0 2px 8px rgba(0,0,0,0.25);font:600 12px/1 system-ui,sans-serif;cursor:grab;user-select:none;white-space:nowrap;";
    el.textContent = label;
    return el;
}

function snapRadius(rawKm, selectedZone) {
    if (!state.zoneSnapEnabled) return { radiusKm: Number(rawKm.toFixed(2)), snapped: false };
    const others = (state.smartZones || []).filter(z => z.id !== selectedZone.id);
    for (const o of others) {
        if (Math.abs(rawKm - o.outerRadiusKm) <= 0.14) {
            return { radiusKm: Number(o.outerRadiusKm.toFixed(2)), snapped: true };
        }
        if (o.innerRadiusKm > 0 && Math.abs(rawKm - o.innerRadiusKm) <= 0.14) {
            return { radiusKm: Number(o.innerRadiusKm.toFixed(2)), snapped: true };
        }
    }
    const nearestHalf = Math.round(rawKm * 2) / 2;
    if (nearestHalf >= 0.5 && Math.abs(rawKm - nearestHalf) <= 0.10) {
        return { radiusKm: nearestHalf, snapped: true };
    }
    return { radiusKm: Number(rawKm.toFixed(2)), snapped: false };
}

function getGridStepKm() {
    if (!state.map) return 1.0;
    const z = state.map.getZoom();
    if (z >= 14) return 0.5;
    if (z >= 12) return 1.0;
    if (z >= 10) return 2.0;
    return 5.0;
}

function snapToGridIntersection(lngLat) {
    if (!state.zoneGridEnabled || !state.zoneSnapEnabled || !state.anchorCenter) return null;
    const stepKm = getGridStepKm();
    const [aLng, aLat] = state.anchorCenter;
    const latRad = (aLat * Math.PI) / 180.0;
    const cosLat = Math.max(0.1, Math.abs(Math.cos(latRad)));
    const dLat = stepKm / 111.32;
    const dLng = stepKm / (111.32 * cosLat);

    const kLng = Math.round((lngLat[0] - aLng) / dLng);
    const kLat = Math.round((lngLat[1] - aLat) / dLat);
    const gx = Number((aLng + kLng * dLng).toFixed(6));
    const gy = Number((aLat + kLat * dLat).toFixed(6));
    if (haversineKm(lngLat, [gx, gy]) <= stepKm * 0.22) {
        return [gx, gy];
    }
    return null;
}

function projectToSegment(p, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return a;
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return [Number((a[0] + t * dx).toFixed(6)), Number((a[1] + t * dy).toFixed(6))];
}

function findSnapTargetForPoint(lngLat, excludeDrawId = null) {
    if (!state.zoneSnapEnabled) return null;
    const thresholdKm = Math.max(0.08, getGridStepKm() * 0.16);
    const rings = [];

    for (const z of (state.smartZones || [])) {
        rings.push(buildCircleRing(z.center[0], z.center[1], z.outerRadiusKm, 64));
        if (z.kind === 'ring' && z.innerRadiusKm > 0.1) {
            rings.push(buildCircleRing(z.center[0], z.center[1], z.innerRadiusKm, 64));
        }
    }
    if (state.draw) {
        for (const f of (state.draw.getAll()?.features || [])) {
            if (excludeDrawId && f.id === excludeDrawId) continue;
            if (f.geometry?.type === "Polygon" && f.geometry.coordinates?.[0]) {
                rings.push(f.geometry.coordinates[0]);
            }
        }
    }

    let bestPt = null;
    let bestDist = thresholdKm;
    // 1. Vertex snap
    for (const ring of rings) {
        for (const v of ring) {
            const d = haversineKm(lngLat, v);
            if (d < bestDist) {
                bestDist = d;
                bestPt = [v[0], v[1]];
            }
        }
    }
    if (bestPt) return { point: bestPt, kind: "vertex" };

    // 2. Edge snap
    for (const ring of rings) {
        for (let i = 0; i < ring.length - 1; i++) {
            const proj = projectToSegment(lngLat, ring[i], ring[i + 1]);
            const d = haversineKm(lngLat, proj);
            if (d < bestDist) {
                bestDist = d;
                bestPt = proj;
            }
        }
    }
    if (bestPt) return { point: bestPt, kind: "edge" };

    // 3. Cartesian grid intersection snap
    const gridPt = snapToGridIntersection(lngLat);
    if (gridPt) return { point: gridPt, kind: "grid" };

    return null;
}

function snapCenter(lngLat, selectedZone) {
    if (!state.zoneSnapEnabled) return { center: lngLat, snapped: false };
    const candidates = (state.smartZones || [])
        .filter(z => z.id !== selectedZone.id)
        .map(z => z.center);
    if (state.anchorCenter) candidates.push(state.anchorCenter);

    for (const c of candidates) {
        if (haversineKm(lngLat, c) <= 0.15) {
            return { center: [c[0], c[1]], snapped: true };
        }
    }
    const gridPt = snapToGridIntersection(lngLat);
    if (gridPt) return { center: gridPt, snapped: true };

    return { center: [Number(lngLat[0].toFixed(6)), Number(lngLat[1].toFixed(6))], snapped: false };
}

function refreshZoneMarkers() {
    clearZoneMarkers();
    if (!state.map || !window.maplibregl) return;
    const zone = (state.smartZones || []).find(z => z.id === state.selectedZoneId);
    if (!zone) return;

    const sorted = getSortedSmartZones();
    const idx = sorted.findIndex(z => z.id === zone.id);
    const accent = ZONE_LINE_PALETTE[idx >= 0 ? idx % ZONE_LINE_PALETTE.length : 0];

    // 1. Center drag handle
    const centerEl = createHandleElement("⊕ Центр", "#ffffff", accent);
    const centerMarker = new window.maplibregl.Marker({ element: centerEl, draggable: true })
        .setLngLat(zone.center)
        .addTo(state.map);

    let outerMarker = null;
    let innerMarker = null;

    centerMarker.on("dragstart", () => pushUndoSnapshot());
    centerMarker.on("drag", () => {
        const ll = centerMarker.getLngLat();
        const { center, snapped } = snapCenter([ll.lng, ll.lat], zone);
        zone.center = center;
        centerEl.textContent = snapped ? "⊕ 🧲 Центр" : "⊕ Центр";
        if (snapped) centerMarker.setLngLat(center);
        if (outerMarker) outerMarker.setLngLat(offsetEastWestLngLat(zone.center, zone.outerRadiusKm));
        if (innerMarker) innerMarker.setLngLat(offsetEastWestLngLat(zone.center, -zone.innerRadiusKm));
        renderSmartZones();
    });
    centerMarker.on("dragend", () => {
        centerEl.textContent = "⊕ Центр";
        syncAllZonesToDotNet();
    });
    state.zoneMarkers.push(centerMarker);

    // 2. Outer radius handle (East)
    const outerEl = createHandleElement("↔ " + zone.outerRadiusKm.toFixed(1) + " км", "#ffffff", accent);
    outerMarker = new window.maplibregl.Marker({ element: outerEl, draggable: true })
        .setLngLat(offsetEastWestLngLat(zone.center, zone.outerRadiusKm))
        .addTo(state.map);

    outerMarker.on("dragstart", () => pushUndoSnapshot());
    outerMarker.on("drag", () => {
        const ll = outerMarker.getLngLat();
        const minR = zone.kind === 'ring' ? zone.innerRadiusKm + 0.2 : 0.2;
        const rawDist = Math.max(minR, haversineKm(zone.center, [ll.lng, ll.lat]));
        const { radiusKm, snapped } = snapRadius(rawDist, zone);
        zone.outerRadiusKm = Math.max(minR, radiusKm);
        const clampedPos = offsetEastWestLngLat(zone.center, zone.outerRadiusKm);
        outerMarker.setLngLat(clampedPos);
        outerEl.textContent = "↔ " + zone.outerRadiusKm.toFixed(1) + " км";
        renderSmartZones();
    });
    outerMarker.on("dragend", () => {
        outerEl.textContent = "↔ " + zone.outerRadiusKm.toFixed(1) + " км";
        syncAllZonesToDotNet();
    });
    state.zoneMarkers.push(outerMarker);

    // 3. Inner radius handle (West, for rings only)
    if (zone.kind === 'ring') {
        const innerEl = createHandleElement("⭕ " + zone.innerRadiusKm.toFixed(1) + " км", "#ffffff", accent);
        innerMarker = new window.maplibregl.Marker({ element: innerEl, draggable: true })
            .setLngLat(offsetEastWestLngLat(zone.center, -zone.innerRadiusKm))
            .addTo(state.map);

        innerMarker.on("dragstart", () => pushUndoSnapshot());
        innerMarker.on("drag", () => {
            const ll = innerMarker.getLngLat();
            const maxR = Math.max(0.2, zone.outerRadiusKm - 0.2);
            const rawDist = Math.min(maxR, Math.max(0.2, haversineKm(zone.center, [ll.lng, ll.lat])));
            const { radiusKm, snapped } = snapRadius(rawDist, zone);
            zone.innerRadiusKm = Math.min(maxR, Math.max(0.2, radiusKm));
            const clampedPos = offsetEastWestLngLat(zone.center, -zone.innerRadiusKm);
            innerMarker.setLngLat(clampedPos);
            innerEl.textContent = "⭕ " + zone.innerRadiusKm.toFixed(1) + " км";
            renderSmartZones();
        });
        innerMarker.on("dragend", () => {
            innerEl.textContent = "⭕ " + zone.innerRadiusKm.toFixed(1) + " км";
            syncAllZonesToDotNet();
        });
        state.zoneMarkers.push(innerMarker);
    }
}

function syncAllZonesToDotNet() {
    const features = [];
    const sorted = getSortedSmartZones();
    for (const z of sorted) {
        features.push({
            type: "Feature",
            geometry: {
                type: "Polygon",
                coordinates: [buildCircleRing(z.center[0], z.center[1], z.outerRadiusKm, 64)]
            },
            properties: {}
        });
    }
    if (state.draw) {
        const data = state.draw.getAll();
        if (data && data.features) {
            features.push(...data.features);
        }
    }
    const wktResult = features.length > 0 ? geojsonFeaturesToWkt(features) : "";
    if (state.activeDotNetRef) {
        state.activeDotNetRef.invokeMethodAsync("OnPolygonChanged", wktResult);
    }
}

function fitSmartAndDrawBounds() {
    const allLngs = [];
    const allLats = [];
    for (const z of (state.smartZones || [])) {
        for (const pt of buildCircleRing(z.center[0], z.center[1], z.outerRadiusKm, 16)) {
            allLngs.push(pt[0]);
            allLats.push(pt[1]);
        }
    }
    if (state.draw) {
        const data = state.draw.getAll();
        for (const feat of (data?.features || [])) {
            for (const pt of (feat.geometry?.coordinates?.[0] || [])) {
                allLngs.push(pt[0]);
                allLats.push(pt[1]);
            }
        }
    }
    if (allLngs.length > 0 && allLats.length > 0) {
        fitToBounds(Math.min(...allLngs), Math.min(...allLats), Math.max(...allLngs), Math.max(...allLats), 80, 15);
    }
}

export async function startPolygonDraw(wkt, initialColors) {
    state.isPolygonDrawActive = true;
    if (state.zoneSnapEnabled === undefined) state.zoneSnapEnabled = true;
    state.zoneGridEnabled = false;
    await loadMapboxDraw();

    await ensureMap(state.activeStyleUrl);
    if (!state.isPolygonDrawActive || !state.map) return;

    if (state.draw) {
        try { state.map.removeControl(state.draw); } catch (e) { }
    }
    clearZoneMarkers();
    state.smartZones = [];
    state.selectedZoneId = null;

    const drawStyles = [
        {
            id: "gl-draw-polygon-fill-inactive",
            type: "fill",
            filter: ["all", ["==", "active", "false"], ["==", "$type", "Polygon"], ["!=", "mode", "static"]],
            paint: { "fill-color": ["coalesce", ["get", "user_color"], "#3b82f6"], "fill-opacity": 0.30 }
        },
        {
            id: "gl-draw-polygon-fill-active",
            type: "fill",
            filter: ["all", ["==", "active", "true"], ["==", "$type", "Polygon"]],
            paint: { "fill-color": ["coalesce", ["get", "user_color"], "#3b82f6"], "fill-opacity": 0.42 }
        },
        {
            id: "gl-draw-polygon-stroke-inactive",
            type: "line",
            filter: ["all", ["==", "active", "false"], ["==", "$type", "Polygon"], ["!=", "mode", "static"]],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": ["coalesce", ["get", "user_color"], "#2563eb"], "line-width": 3 }
        },
        {
            id: "gl-draw-polygon-stroke-active",
            type: "line",
            filter: ["all", ["==", "active", "true"], ["==", "$type", "Polygon"]],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": ["coalesce", ["get", "user_color"], "#1d4ed8"], "line-dasharray": [2, 2], "line-width": 3 }
        },
        {
            id: "gl-draw-line-active",
            type: "line",
            filter: ["all", ["==", "$type", "LineString"], ["==", "active", "true"]],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#3b82f6", "line-dasharray": [2, 2], "line-width": 3 }
        },
        {
            id: "gl-draw-polygon-midpoint",
            type: "circle",
            filter: ["all", ["==", "$type", "Point"], ["==", "meta", "midpoint"]],
            paint: { "circle-radius": 4, "circle-color": "#ffffff", "circle-stroke-width": 2, "circle-stroke-color": "#3b82f6" }
        },
        {
            id: "gl-draw-polygon-and-line-vertex-active",
            type: "circle",
            filter: ["all", ["==", "meta", "vertex"], ["==", "$type", "Point"], ["!=", "mode", "static"]],
            paint: { "circle-radius": 6, "circle-color": "#ffffff", "circle-stroke-width": 2.5, "circle-stroke-color": "#1d4ed8" }
        }
    ];

    state.draw = new window.MapboxDraw({
        displayControlsDefault: false,
        controls: {},
        userProperties: true,
        styles: drawStyles,
        defaultMode: 'simple_select'
    });
    state.map.addControl(state.draw);

    const center = state.map.getCenter();
    state.anchorCenter = [Number(center.lng.toFixed(6)), Number(center.lat.toFixed(6))];

    if (wkt && wkt.trim().length > 0) {
        const features = wktToGeoJsonFeatures(wkt);
        const detectedCircles = [];
        for (const feat of features) {
            const ring = feat.geometry?.coordinates?.[0];
            const circle = detectCircleFromRing(ring);
            if (circle) {
                detectedCircles.push(circle);
            } else {
                state.draw.add(feat);
            }
        }
        detectedCircles.sort((a, b) => a.radiusKm - b.radiusKm);
        for (let i = 0; i < detectedCircles.length; i++) {
            const c = detectedCircles[i];
            const prev = i > 0 ? detectedCircles[i - 1] : null;
            const isConcentricRing = prev && haversineKm(c.center, prev.center) <= 0.25 && c.radiusKm > prev.radiusKm + 0.1;
            const id = "zone-" + Date.now() + "-" + i;
            const customColor = Array.isArray(initialColors) && initialColors[i] ? initialColors[i] : undefined;
            state.smartZones.push({
                id,
                kind: isConcentricRing ? 'ring' : 'circle',
                center: c.center,
                outerRadiusKm: c.radiusKm,
                innerRadiusKm: isConcentricRing ? prev.radiusKm : 0,
                color: customColor
            });
        }
        if (state.smartZones.length > 0) {
            state.anchorCenter = [...state.smartZones[0].center];
            state.selectedZoneId = state.smartZones[state.smartZones.length - 1].id;
        }
    }

    for (const lid of ["zone-fill", "zone-line"]) {
        if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none");
    }
    renderEditorGrid();
    renderSmartZones();
    refreshZoneMarkers();
    fitSmartAndDrawBounds();
    if (state.map && !state.map.isStyleLoaded()) {
        state.map.once("load", () => {
            if (!state.isPolygonDrawActive) return;
            for (const lid of ["zone-fill", "zone-line"]) { if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none"); }
            renderEditorGrid(); renderSmartZones(); refreshZoneMarkers(); fitSmartAndDrawBounds();
        });
    }

    const applyPolygonSnapping = (e) => {
        if (!state.draw || !state.zoneSnapEnabled || !e?.features) return;
        for (const feat of e.features) {
            if (feat.geometry?.type !== "Polygon" || !feat.geometry.coordinates?.[0]) continue;
            const ring = feat.geometry.coordinates[0];
            let changed = false;
            const snappedRing = ring.map((pt, idx) => {
                if (idx === ring.length - 1) return pt;
                const snap = findSnapTargetForPoint(pt, feat.id);
                if (snap) { changed = true; return snap.point; }
                return pt;
            });
            if (snappedRing.length > 1) snappedRing[snappedRing.length - 1] = [...snappedRing[0]];
            if (changed) {
                feat.geometry.coordinates[0] = snappedRing;
                state.draw.add(feat);
            }
        }
    };

    const updateDrawnPolygon = (e) => {
        if (e && (e.type === 'draw.create' || e.type === 'draw.update')) {
            pushUndoSnapshot();
            applyPolygonSnapping(e);
        }
        if (e && e.type === 'draw.create' && e.features?.[0]?.id) {
            state.selectedZoneId = null;
            if (!e.features[0].properties?.color) {
                const usedCount = (state.smartZones?.length || 0) + (state.draw.getAll()?.features?.length || 1) - 1;
                state.draw.setFeatureProperty(e.features[0].id, "color", ZONE_PALETTE[usedCount % ZONE_PALETTE.length]);
            }
            refreshZoneMarkers();
            renderSmartZones();
        }
        syncAllZonesToDotNet();
    };

    const onDrawSelectionChange = () => {
        if (!state.draw) return;
        const ids = state.draw.getSelectedIds();
        if (ids && ids.length > 0) {
            state.selectedZoneId = null;
            renderSmartZones();
            refreshZoneMarkers();
        }
        syncAllZonesToDotNet();
    };

    if (state._drawCreateHandler) {
        state.map.off('draw.create', state._drawCreateHandler);
        state.map.off('draw.update', state._drawUpdateHandler);
        state.map.off('draw.delete', state._drawDeleteHandler);
        if (state._drawSelectionHandler) state.map.off('draw.selectionchange', state._drawSelectionHandler);
    }

    state._drawCreateHandler = updateDrawnPolygon;
    state._drawUpdateHandler = updateDrawnPolygon;
    state._drawDeleteHandler = updateDrawnPolygon;
    state._drawSelectionHandler = onDrawSelectionChange;

    state.map.on('draw.create', state._drawCreateHandler);
    state.map.on('draw.update', state._drawUpdateHandler);
    state.map.on('draw.delete', state._drawDeleteHandler);
    state.map.on('draw.selectionchange', state._drawSelectionHandler);

    if (!state._gridMoveHandler) {
        state._gridMoveHandler = () => { if (state.zoneGridEnabled) renderEditorGrid(); };
        state.map.on('moveend', state._gridMoveHandler);
    }
    if (!state._zoneKeydownHandler) {
        state._zoneKeydownHandler = (ev) => {
            if (!state.isPolygonDrawActive) return;
            const tag = ev.target?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea') return;
            if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
                ev.preventDefault();
                undoZoneChange();
                return;
            }
            if (ev.key === 'Escape' && state.draw) {
                state.draw.changeMode('simple_select');
                return;
            }
            if (ev.key === 'Delete') {
                deleteSelectedZone();
            }
        };
        window.addEventListener('keydown', state._zoneKeydownHandler);
    }
    if (!state._snapMouseMoveHandler) {
        state._snapMouseMoveHandler = (ev) => {
            if (!state.map || !state.draw) return;
            const snapSrc = state.map.getSource(EDITOR_SNAP_SOURCE);
            if (!snapSrc) return;
            const mode = state.draw.getMode();
            if (!state.zoneSnapEnabled || (mode !== 'draw_polygon' && mode !== 'direct_select')) {
                snapSrc.setData({ type: "FeatureCollection", features: [] });
                return;
            }
            const selectedIds = state.draw.getSelectedIds();
            const snap = findSnapTargetForPoint([ev.lngLat.lng, ev.lngLat.lat], selectedIds?.[0] || null);
            snapSrc.setData({
                type: "FeatureCollection",
                features: snap ? [{ type: "Feature", geometry: { type: "Point", coordinates: snap.point }, properties: { kind: snap.kind } }] : []
            });
        };
        state.map.on('mousemove', state._snapMouseMoveHandler);
    }
}

export async function stopPolygonDraw() {
    state.isPolygonDrawActive = false;
    if (state._zoneKeydownHandler) {
        window.removeEventListener('keydown', state._zoneKeydownHandler);
        state._zoneKeydownHandler = null;
    }
    clearZoneMarkers();
    removeEditorZoneLayers();
    if (state.map) {
        const vis = state.showZoneLayer !== false ? "visible" : "none";
        for (const lid of ["zone-fill", "zone-line"]) {
            if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", vis);
        }
    }
    state.smartZones = [];
    state.selectedZoneId = null;

    if (state.map && state.draw) {
        try { state.map.removeControl(state.draw); } catch (e) { }
        state.draw = null;
    }
    if (state.map && state._drawCreateHandler) {
        state.map.off('draw.create', state._drawCreateHandler);
        state.map.off('draw.update', state._drawUpdateHandler);
        state.map.off('draw.delete', state._drawDeleteHandler);
        state._drawCreateHandler = null;
        state._drawUpdateHandler = null;
        state._drawDeleteHandler = null;
    }
}

function pushUndoSnapshot() {
    state.zoneUndoStack = state.zoneUndoStack || [];
    const snap = JSON.stringify({
        zones: state.smartZones || [],
        selectedZoneId: state.selectedZoneId || null,
        drawFeatures: state.draw ? (state.draw.getAll()?.features || []) : []
    });
    if (state.zoneUndoStack.length > 0 && state.zoneUndoStack[state.zoneUndoStack.length - 1] === snap) {
        return;
    }
    state.zoneUndoStack.push(snap);
    if (state.zoneUndoStack.length > 25) {
        state.zoneUndoStack.shift();
    }
}

export function undoZoneChange() {
    if (!state.zoneUndoStack || state.zoneUndoStack.length === 0) return false;
    try {
        const snap = JSON.parse(state.zoneUndoStack.pop());
        state.smartZones = snap.zones || [];
        state.selectedZoneId = snap.selectedZoneId || (state.smartZones.length > 0 ? state.smartZones[state.smartZones.length - 1].id : null);
        if (state.draw) {
            state.draw.deleteAll();
            for (const f of (snap.drawFeatures || [])) {
                state.draw.add(f);
            }
        }
        renderSmartZones();
        refreshZoneMarkers();
        syncAllZonesToDotNet();
        return true;
    } catch (e) {
        return false;
    }
}

export function selectZoneById(zoneId) {
    if (!state.smartZones) return;
    const found = state.smartZones.find(z => z.id === zoneId);
    if (found) {
        state.selectedZoneId = found.id;
        renderSmartZones();
        refreshZoneMarkers();
    }
}

export function setSelectedZoneColor(color) {
    if (!color) return;
    if (state.smartZones && state.selectedZoneId) {
        const zone = state.smartZones.find(z => z.id === state.selectedZoneId);
        if (zone) {
            pushUndoSnapshot();
            zone.color = color;
            for (const lid of ["zone-fill", "zone-line"]) {
                if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none");
            }
            renderSmartZones();
            refreshZoneMarkers();
            return;
        }
    }
    if (state.draw) {
        const ids = state.draw.getSelectedIds();
        if (ids && ids.length > 0) {
            pushUndoSnapshot();
            for (const id of ids) {
                state.draw.setFeatureProperty(id, "color", color);
            }
            const feats = state.draw.getAll()?.features || [];
            for (const f of feats) {
                if (ids.includes(f.id)) state.draw.add(f);
            }
            syncAllZonesToDotNet();
        }
    }
}

export function setSelectedZoneRadii(innerKm, outerKm) {
    if (!state.smartZones || !state.selectedZoneId) return;
    const zone = state.smartZones.find(z => z.id === state.selectedZoneId);
    if (!zone) return;
    pushUndoSnapshot();
    const safeOuter = Math.max(0.2, Number(outerKm) || zone.outerRadiusKm);
    if (zone.kind === 'ring') {
        const safeInner = Math.min(safeOuter - 0.2, Math.max(0.1, Number(innerKm) || zone.innerRadiusKm));
        zone.innerRadiusKm = Number(safeInner.toFixed(2));
        zone.outerRadiusKm = Number(Math.max(zone.innerRadiusKm + 0.2, safeOuter).toFixed(2));
    } else {
        zone.outerRadiusKm = Number(safeOuter.toFixed(2));
    }
    for (const lid of ["zone-fill", "zone-line"]) {
        if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none");
    }
    renderEditorGrid();
    renderSmartZones();
    refreshZoneMarkers();
    fitSmartAndDrawBounds();
    if (state.map && !state.map.isStyleLoaded()) {
        state.map.once("load", () => {
            if (!state.isPolygonDrawActive) return;
            for (const lid of ["zone-fill", "zone-line"]) { if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none"); }
            renderEditorGrid(); renderSmartZones(); refreshZoneMarkers(); fitSmartAndDrawBounds();
        });
    }
    syncAllZonesToDotNet();
}

export function centerSelectedZoneOnAnchor() {
    if (!state.smartZones || !state.selectedZoneId || !state.anchorCenter) return;
    const zone = state.smartZones.find(z => z.id === state.selectedZoneId);
    if (!zone) return;
    pushUndoSnapshot();
    zone.center = [...state.anchorCenter];
    for (const lid of ["zone-fill", "zone-line"]) {
        if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none");
    }
    renderEditorGrid();
    renderSmartZones();
    refreshZoneMarkers();
    fitSmartAndDrawBounds();
    if (state.map && !state.map.isStyleLoaded()) {
        state.map.once("load", () => {
            if (!state.isPolygonDrawActive) return;
            for (const lid of ["zone-fill", "zone-line"]) { if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none"); }
            renderEditorGrid(); renderSmartZones(); refreshZoneMarkers(); fitSmartAndDrawBounds();
        });
    }
    syncAllZonesToDotNet();
}

export function getSmartZonesState() {
    const sorted = getSortedSmartZones();
    const canUndo = !!(state.zoneUndoStack && state.zoneUndoStack.length > 0);
    const items = sorted.map((z, idx) => ({
        id: z.id,
        kind: z.kind,
        outerRadiusKm: Number(z.outerRadiusKm.toFixed(2)),
        innerRadiusKm: Number((z.innerRadiusKm || 0).toFixed(2)),
        color: z.color || ZONE_PALETTE[idx % ZONE_PALETTE.length],
        isSelected: z.id === state.selectedZoneId,
        canUndo
    }));

    if (state.draw) {
        const selectedIds = state.draw.getSelectedIds() || [];
        const feats = state.draw.getAll()?.features || [];
        for (const f of feats) {
            items.push({
                id: String(f.id),
                kind: "polygon",
                outerRadiusKm: 0,
                innerRadiusKm: 0,
                color: f.properties?.color || "#3b82f6",
                isSelected: !state.selectedZoneId && selectedIds.includes(f.id),
                canUndo
            });
        }
    }
    return items;
}

export async function drawCircleZone(radiusKm) {
    if (!state.map) return;
    pushUndoSnapshot();
    const center = state.anchorCenter || [Number(state.map.getCenter().lng.toFixed(6)), Number(state.map.getCenter().lat.toFixed(6))];
    const r = Math.max(0.2, Number(radiusKm) || 2.0);
    const id = "zone-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    state.smartZones = state.smartZones || [];
    const color = ZONE_PALETTE[state.smartZones.length % ZONE_PALETTE.length];
    state.smartZones.push({
        id,
        kind: 'circle',
        center: [...center],
        outerRadiusKm: r,
        innerRadiusKm: 0,
        color
    });
    state.selectedZoneId = id;
    if (state.draw) state.draw.changeMode('simple_select');
    for (const lid of ["zone-fill", "zone-line"]) {
        if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none");
    }
    renderEditorGrid();
    renderSmartZones();
    refreshZoneMarkers();
    fitSmartAndDrawBounds();
    if (state.map && !state.map.isStyleLoaded()) {
        state.map.once("load", () => {
            if (!state.isPolygonDrawActive) return;
            for (const lid of ["zone-fill", "zone-line"]) { if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none"); }
            renderEditorGrid(); renderSmartZones(); refreshZoneMarkers(); fitSmartAndDrawBounds();
        });
    }
    syncAllZonesToDotNet();
}

export async function addRingZone() {
    if (!state.map) return;
    pushUndoSnapshot();
    state.smartZones = state.smartZones || [];
    const sorted = getSortedSmartZones();
    const prev = sorted.length > 0 ? sorted[sorted.length - 1] : null;
    const center = prev
        ? [...prev.center]
        : (state.anchorCenter || [Number(state.map.getCenter().lng.toFixed(6)), Number(state.map.getCenter().lat.toFixed(6))]);
    const innerR = prev ? prev.outerRadiusKm : 2.0;
    const outerR = Number((innerR + 2.5).toFixed(2));
    const id = "zone-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    const color = ZONE_PALETTE[state.smartZones.length % ZONE_PALETTE.length];
    state.smartZones.push({
        id,
        kind: 'ring',
        center,
        outerRadiusKm: outerR,
        innerRadiusKm: innerR,
        color
    });
    state.selectedZoneId = id;
    if (state.draw) state.draw.changeMode('simple_select');
    for (const lid of ["zone-fill", "zone-line"]) {
        if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none");
    }
    renderEditorGrid();
    renderSmartZones();
    refreshZoneMarkers();
    fitSmartAndDrawBounds();
    if (state.map && !state.map.isStyleLoaded()) {
        state.map.once("load", () => {
            if (!state.isPolygonDrawActive) return;
            for (const lid of ["zone-fill", "zone-line"]) { if (state.map.getLayer(lid)) state.map.setLayoutProperty(lid, "visibility", "none"); }
            renderEditorGrid(); renderSmartZones(); refreshZoneMarkers(); fitSmartAndDrawBounds();
        });
    }
    syncAllZonesToDotNet();
}

function ensureEditorGridLayer() {
    if (!state.map) return;
    if (!state.map.getSource(EDITOR_GRID_SOURCE)) {
        state.map.addSource(EDITOR_GRID_SOURCE, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] }
        });
    }
    if (!state.map.getLayer(EDITOR_GRID_LINE)) {
        const beforeId = state.map.getLayer(EDITOR_ZONES_FILL) ? EDITOR_ZONES_FILL : undefined;
        state.map.addLayer({
            id: EDITOR_GRID_LINE,
            type: "line",
            source: EDITOR_GRID_SOURCE,
            paint: {
                "line-color": "#64748b",
                "line-width": 1,
                "line-opacity": 0.38,
                "line-dasharray": [3, 3]
            }
        }, beforeId);
    }
    if (!state.map.getSource(EDITOR_SNAP_SOURCE)) {
        state.map.addSource(EDITOR_SNAP_SOURCE, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] }
        });
    }
    if (!state.map.getLayer(EDITOR_SNAP_CIRCLE)) {
        state.map.addLayer({
            id: EDITOR_SNAP_CIRCLE,
            type: "circle",
            source: EDITOR_SNAP_SOURCE,
            paint: {
                "circle-radius": 7,
                "circle-color": "#ffffff",
                "circle-stroke-width": 3,
                "circle-stroke-color": "#ec4899"
            }
        });
    }
}

function renderEditorGrid() {
    if (!state.map) return;
    ensureEditorGridLayer();
    const src = state.map.getSource(EDITOR_GRID_SOURCE);
    if (!src) return;
    if (!state.zoneGridEnabled || !state.anchorCenter) {
        src.setData({ type: "FeatureCollection", features: [] });
        return;
    }

    const bounds = state.map.getBounds();
    const [aLng, aLat] = state.anchorCenter;
    const stepKm = getGridStepKm();
    const latRad = (aLat * Math.PI) / 180.0;
    const cosLat = Math.max(0.1, Math.abs(Math.cos(latRad)));
    const dLat = stepKm / 111.32;
    const dLng = stepKm / (111.32 * cosLat);

    const minLng = bounds.getWest();
    const maxLng = bounds.getEast();
    const minLat = bounds.getSouth();
    const maxLat = bounds.getNorth();

    const startX = Math.floor((minLng - aLng) / dLng);
    const endX = Math.ceil((maxLng - aLng) / dLng);
    const startY = Math.floor((minLat - aLat) / dLat);
    const endY = Math.ceil((maxLat - aLat) / dLat);

    const features = [];
    if (endX - startX <= 60) {
        for (let i = startX; i <= endX; i++) {
            const x = Number((aLng + i * dLng).toFixed(6));
            features.push({
                type: "Feature",
                geometry: { type: "LineString", coordinates: [[x, minLat], [x, maxLat]] },
                properties: {}
            });
        }
    }
    if (endY - startY <= 60) {
        for (let j = startY; j <= endY; j++) {
            const y = Number((aLat + j * dLat).toFixed(6));
            features.push({
                type: "Feature",
                geometry: { type: "LineString", coordinates: [[minLng, y], [maxLng, y]] },
                properties: {}
            });
        }
    }
    src.setData({ type: "FeatureCollection", features });
}

export function setZoneGridEnabled(enabled) {
    state.zoneGridEnabled = !!enabled;
    renderEditorGrid();
}

export function setZoneSnapEnabled(enabled) {
    state.zoneSnapEnabled = !!enabled;
}

export function deleteSelectedZone() {
    if (state.selectedZoneId && state.smartZones && state.smartZones.length > 0) {
        pushUndoSnapshot();
        state.smartZones = state.smartZones.filter(z => z.id !== state.selectedZoneId);
        state.selectedZoneId = state.smartZones.length > 0 ? state.smartZones[state.smartZones.length - 1].id : null;
        renderSmartZones();
        refreshZoneMarkers();
        syncAllZonesToDotNet();
        return;
    }
    if (state.draw) {
        const ids = state.draw.getSelectedIds();
        if (ids && ids.length > 0) {
            pushUndoSnapshot();
            state.draw.trash();
            syncAllZonesToDotNet();
        }
    }
}

export function setPolygonDrawMode(mode) {
    if (!state.draw) return;
    try {
        if (mode === 'draw_polygon') {
            state.selectedZoneId = null;
            renderSmartZones();
            refreshZoneMarkers();
        }
        state.draw.changeMode(mode || 'draw_polygon');
    } catch (e) { }
}

export function clearDrawnPolygons() {
    pushUndoSnapshot();
    state.smartZones = [];
    state.selectedZoneId = null;
    clearZoneMarkers();
    renderSmartZones();
    if (state.draw) state.draw.deleteAll();
    if (state.activeDotNetRef) {
        state.activeDotNetRef.invokeMethodAsync("OnPolygonChanged", "");
    }
}
export async function destroyMap(force = false) {
    if (!force && typeof document !== "undefined") {
        const liveContainer = document.getElementById(MAP_CONTAINER_ID)
            || document.querySelector("figure[map], .map-canvas");
        if (liveContainer && liveContainer.isConnected && state.map && state.map.getContainer() === liveContainer) {
            return;
        }
    }
    if (state.map) {
        try {
            state.map.remove();
        } catch (e) {
            console.error("Error removing map instance:", e);
        }
        state.map = null;
    }
    state.mapReady = false;
    state.mapReadyPromise = null;
    state.draw = null;
    state.isPolygonDrawActive = false;
    state._drawCreateHandler = null;
    state._drawUpdateHandler = null;
    state._drawDeleteHandler = null;
}

export function resizeMap() {
    if (state.map) {
        try {
            state.map.resize();
        } catch (e) { }
    }
}

export function autoMountMap() {
    if (typeof document === "undefined") return;
    const container = document.getElementById(MAP_CONTAINER_ID)
        || document.querySelector("figure[map], .map-canvas");
    if (!container) return;

    if (!container._mapMounted) {
        if (!state.map || state.map.getContainer() !== container) {
            container._mapMounted = true;
            initializeMap().catch(err => console.error("Map auto-mount failed:", err));
        }
    }
}
