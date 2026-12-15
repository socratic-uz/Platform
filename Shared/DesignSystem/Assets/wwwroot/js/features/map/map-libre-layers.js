import {
    state,
    ORG_SOURCE_ID,
    USER_SOURCE_ID,
    WAYPOINT_SOURCE_ID,
    ROUTE_SOURCE_ID,
    ZONE_SOURCE_ID,
    OVERLAY_VECTOR_SOURCE_ID,
    TRANSPORT_LAYER_ID,
    TRAFFIC_LAYER_ID,
    SELECTED_PLACE_SOURCE_ID
} from './map-libre-state.js';

import {
    getFallbackStyle,
    ensureMap
} from './map-libre-core.js';

export function closeOrganizationPopup() {
    if (!state.organizationPopup) return;
    state.organizationPopup.remove();
    state.organizationPopup = null;
}

export function showOrganizationPopup(feature, lngLat) {
    if (!state.map || !window.maplibregl?.Popup) return;

    const popupHtml = feature?.properties?.popupHtml;
    if (!popupHtml) return;

    const id = String(feature?.properties?.id || "").trim();

    closeOrganizationPopup();

    state.organizationPopup = new window.maplibregl.Popup({ closeButton: true, closeOnClick: true })
        .setLngLat(lngLat)
        .setHTML(popupHtml)
        .addTo(state.map);

    const popupElement = state.organizationPopup.getElement();
    const container = popupElement?.querySelector(".org-popup");
    if (!container) return;

    container.addEventListener("click", (event) => {
        const action = event?.target?.getAttribute?.("data-action");
        if (!action || !state.activeDotNetRef?.invokeMethodAsync) return;

        if (action === "route") {
            state.activeDotNetRef.invokeMethodAsync("OnMapMarkerRouteById", id).catch(() => { });
            closeOrganizationPopup();
            return;
        }

        if (action === "add-waypoint") {
            state.activeDotNetRef.invokeMethodAsync("OnMapMarkerAddWaypointById", id).catch(() => { });
            closeOrganizationPopup();
        }
    });
}

export function getSource(id) {
    if (!state.map) return null;
    if (!state.mapReady && typeof state.map.isStyleLoaded === "function" && state.map.isStyleLoaded()) {
        state.mapReady = true;
        ensureSourcesAndLayers();
    }
    if (!state.mapReady) return null;
    const source = state.map.getSource(id);
    return source && typeof source.setData === "function" ? source : null;
}

export function syncOsmPois() {
    const source = getSource("osm-pois");
    if (!source) return;
    source.setData(state.osmPoiGeoJson || { type: "FeatureCollection", features: [] });
}

export function syncOrganizations() {
    const source = getSource(ORG_SOURCE_ID);
    if (!source) return;
    source.setData(state.organizationGeoJson || { type: "FeatureCollection", features: [] });
}

export function syncUser() {
    const source = getSource(USER_SOURCE_ID);
    if (!source) return;
    source.setData(state.userLocationGeoJson || { type: "FeatureCollection", features: [] });
}

export function syncWaypoints() {
    const source = getSource(WAYPOINT_SOURCE_ID);
    if (!source) return;
    source.setData(state.waypointGeoJson || { type: "FeatureCollection", features: [] });
}

export function syncRoute() {
    const source = getSource(ROUTE_SOURCE_ID);
    if (!source) return;
    source.setData(state.routeGeoJson || { type: "FeatureCollection", features: [] });
    if (state.map?.getLayer("route-line")) {
        state.map.setPaintProperty("route-line", "line-color", state.routeColor || "#1d4ed8");
    }
}

export function syncZone() {
    const source = getSource(ZONE_SOURCE_ID);
    if (!source) return;
    source.setData(state.zoneGeoJson || { type: "FeatureCollection", features: [] });
}

export function syncSelectedPlace() {
    const source = getSource(SELECTED_PLACE_SOURCE_ID);
    if (!source) return;
    source.setData(state.selectedPlaceGeoJson || { type: "FeatureCollection", features: [] });
}

export function syncAllSources() {
    syncOsmPois();
    syncOrganizations();
    syncUser();
    syncWaypoints();
    syncRoute();
    syncZone();
    syncSelectedPlace();
}

export function addLayerIfMissing(layer, beforeLayerId) {
    if (!state.map || state.map.getLayer(layer.id)) return;
    if (layer.type === "symbol" && layer.layout?.["text-field"] && !state.map.getStyle()?.glyphs) {
        return;
    }

    try {
        if (beforeLayerId && state.map.getLayer(beforeLayerId)) {
            state.map.addLayer(layer, beforeLayerId);
            return;
        }
        state.map.addLayer(layer);
    } catch (e) {
        console.warn("Skipped layer", layer.id, e?.message || e);
    }
}

export function setLayerVisibility(layerId, isVisible) {
    if (!state.map || !state.map.getLayer(layerId)) return;
    state.map.setLayoutProperty(layerId, "visibility", isVisible ? "visible" : "none");
}

function isDarkMapTheme() {
    return document.documentElement?.getAttribute("data-theme") === "dark";
}

function drawTeardropPin(width, height, topColor, bottomColor, strokeColor, innerKind) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const isSelected = innerKind === "selected";
    const isClicked = innerKind === "clicked";
    const s = width / 48;
    const cx = width / 2;

    if (isSelected || isClicked) {
        // Classic Google Maps pin: compact 1:1.40 proportions, full rounded shoulders & smooth rounded ~2px tip
        const cy = 22 * s;
        const r = 17.5 * s;
        const tipY = cy + r * 1.82;

        ctx.save();
        const shadowGrad = ctx.createRadialGradient(cx, tipY + 0.5 * s, 0.5 * s, cx, tipY + 0.5 * s, 7.5 * s);
        shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.28)");
        shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.ellipse(cx, tipY + 0.5 * s, 7.5 * s, 2.8 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.bezierCurveTo(cx - r * 0.56, cy - r, cx - r, cy - r * 0.56, cx - r, cy);
        ctx.bezierCurveTo(cx - r, cy + r * 0.62, cx - r * 0.34, cy + r * 1.12, cx - 1.1 * s, tipY - 1.0 * s);
        ctx.quadraticCurveTo(cx, tipY + 0.6 * s, cx + 1.1 * s, tipY - 1.0 * s);
        ctx.bezierCurveTo(cx + r * 0.34, cy + r * 1.12, cx + r, cy + r * 0.62, cx + r, cy);
        ctx.bezierCurveTo(cx + r, cy - r * 0.56, cx + r * 0.56, cy - r, cx, cy - r);
        ctx.closePath();

        ctx.fillStyle = bottomColor || topColor;
        ctx.fill();

        // Inner center dot: dark-red (#b31412) for selected red pin, crisp white for blue click pin
        ctx.fillStyle = isSelected ? (strokeColor || "#b31412") : "#ffffff";
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.40, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        return ctx.getImageData(0, 0, width, height);
    }

    // Standard Google Maps POI & cluster lightbulb pin:
    // True 252-deg circular bulb head + subtle inward S-curve neck + rounded narrower tip
    const cy = 21 * s;
    const rOut = 18.0 * s;
    const r = 14.3 * s;
    const tipY = cy + rOut * 1.34;
    const startAngle = Math.PI * 0.22;
    const endAngle = Math.PI * 0.78;
    const lx = cx + rOut * Math.cos(endAngle);
    const ly = cy + rOut * Math.sin(endAngle);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
    ctx.shadowBlur = 3.2 * s;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1.6 * s;

    ctx.beginPath();
    ctx.arc(cx, cy, rOut, endAngle, startAngle, false);
    ctx.bezierCurveTo(
        cx + rOut * 0.63, ly + rOut * 0.17,
        cx + rOut * 0.30, tipY - rOut * 0.18,
        cx + rOut * 0.14, tipY - rOut * 0.03
    );
    ctx.quadraticCurveTo(cx, tipY + rOut * 0.03, cx - rOut * 0.14, tipY - rOut * 0.03);
    ctx.bezierCurveTo(
        cx - rOut * 0.30, tipY - rOut * 0.18,
        lx + rOut * 0.14, ly + rOut * 0.17,
        lx, ly
    );
    ctx.closePath();

    ctx.fillStyle = strokeColor || "#ffffff";
    ctx.fill();
    ctx.restore();

    // Inner colored circle
    ctx.save();
    ctx.fillStyle = bottomColor || topColor;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Inner crisp white glyph
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#ffffff";
    if (innerKind === "restaurant") {
        // 3-prong fork on left + flat-bottom knife on right (matches Google Maps POI glyph)
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(1.4, r * 0.13);
        const fx = cx - r * 0.28;
        ctx.beginPath();
        ctx.moveTo(fx, cy - r * 0.04); ctx.lineTo(fx, cy + r * 0.46);
        ctx.moveTo(fx - r * 0.16, cy - r * 0.46); ctx.lineTo(fx - r * 0.16, cy - r * 0.14);
        ctx.moveTo(fx, cy - r * 0.46); ctx.lineTo(fx, cy - r * 0.14);
        ctx.moveTo(fx + r * 0.16, cy - r * 0.46); ctx.lineTo(fx + r * 0.16, cy - r * 0.14);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, cy - r * 0.14, r * 0.16, 0, Math.PI, false);
        ctx.stroke();

        // Knife blade + stem
        const kx = cx + r * 0.28;
        ctx.beginPath();
        ctx.moveTo(kx + r * 0.06, cy - r * 0.48);
        ctx.lineTo(kx + r * 0.06, cy + r * 0.46);
        ctx.lineTo(kx - r * 0.08, cy + r * 0.46);
        ctx.lineTo(kx - r * 0.08, cy + r * 0.06);
        ctx.lineTo(kx - r * 0.18, cy + r * 0.06);
        ctx.lineTo(kx - r * 0.18, cy - r * 0.28);
        ctx.quadraticCurveTo(kx - r * 0.18, cy - r * 0.48, kx + r * 0.06, cy - r * 0.48);
        ctx.closePath();
        ctx.fill();
    } else if (innerKind === "store") {
        const st = r * 0.44;
        ctx.beginPath();
        ctx.roundRect(cx - st, cy - st * 0.42, st * 2, st * 1.48, 2.2 * s);
        ctx.fill();
        ctx.lineWidth = Math.max(1.4, r * 0.14);
        ctx.beginPath();
        ctx.arc(cx, cy - st * 0.42, st * 0.56, Math.PI, 0, false);
        ctx.stroke();
    } else if (innerKind === "pharmacy") {
        ctx.beginPath();
        ctx.roundRect(cx - r * 0.17, cy - r * 0.48, r * 0.34, r * 0.96, 1.4 * s);
        ctx.roundRect(cx - r * 0.48, cy - r * 0.17, r * 0.96, r * 0.34, 1.4 * s);
        ctx.fill();
    } else if (innerKind === "flower") {
        for (let i = 0; i < 5; i++) {
            const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(a) * r * 0.28, cy + Math.sin(a) * r * 0.28, r * 0.20, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (innerKind === "cosmetics") {
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 0.50);
        ctx.quadraticCurveTo(cx + r * 0.12, cy - r * 0.12, cx + r * 0.50, cy);
        ctx.quadraticCurveTo(cx + r * 0.12, cy + r * 0.12, cx, cy + r * 0.50);
        ctx.quadraticCurveTo(cx - r * 0.12, cy + r * 0.12, cx - r * 0.50, cy);
        ctx.quadraticCurveTo(cx - r * 0.12, cy - r * 0.12, cx, cy - r * 0.50);
        ctx.fill();
    } else if (innerKind === "pets") {
        ctx.beginPath();
        ctx.ellipse(cx, cy + r * 0.18, r * 0.29, r * 0.23, 0, 0, Math.PI * 2);
        ctx.fill();
        const toes = [[-0.33, -0.15], [-0.12, -0.33], [0.12, -0.33], [0.33, -0.15]];
        for (const [tx, ty] of toes) {
            ctx.beginPath();
            ctx.arc(cx + tx * r, cy + ty * r, r * 0.12, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (innerKind === "home-goods") {
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 0.46);
        ctx.lineTo(cx + r * 0.48, cy - r * 0.02);
        ctx.lineTo(cx + r * 0.34, cy - r * 0.02);
        ctx.lineTo(cx + r * 0.34, cy + r * 0.44);
        ctx.lineTo(cx - r * 0.34, cy + r * 0.44);
        ctx.lineTo(cx - r * 0.34, cy - r * 0.02);
        ctx.lineTo(cx - r * 0.48, cy - r * 0.02);
        ctx.closePath();
        ctx.fill();
    } else if (innerKind === "kids") {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const rad = i % 2 === 0 ? r * 0.48 : r * 0.22;
            const a = (i * Math.PI) / 5 - Math.PI / 2;
            const px = cx + Math.cos(a) * rad;
            const py = cy + Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
    } else if (innerKind !== "cluster") {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();

    return ctx.getImageData(0, 0, width, height);
}

function drawUserBlueDot(size) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const c = size / 2;
    // Soft accuracy halo
    ctx.fillStyle = "rgba(66, 133, 244, 0.22)";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.46, 0, Math.PI * 2);
    ctx.fill();

    // Crisp white ring
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Solid Google Blue core
    ctx.fillStyle = "#4285f4";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.20, 0, Math.PI * 2);
    ctx.fill();

    return ctx.getImageData(0, 0, size, size);
}

function drawWaypointBadge(size) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const c = size / 2;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1f2937";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.31, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.13, 0, Math.PI * 2);
    ctx.fill();

    return ctx.getImageData(0, 0, size, size);
}

function ensurePinImages() {
    if (!state.map || typeof state.map.hasImage !== "function" || typeof state.map.addImage !== "function") return;

    const defs = [
        ["pin-org", () => drawTeardropPin(64, 78, "#ea4335", "#ea4335", "#ffffff", "org")],
        ["pin-org-restaurant", () => drawTeardropPin(64, 78, "#f97316", "#f97316", "#ffffff", "restaurant")],
        ["pin-org-store", () => drawTeardropPin(64, 78, "#1a73e8", "#1a73e8", "#ffffff", "store")],
        ["pin-org-pharmacy", () => drawTeardropPin(64, 78, "#d93025", "#d93025", "#ffffff", "pharmacy")],
        ["pin-org-flower", () => drawTeardropPin(64, 78, "#188038", "#188038", "#ffffff", "flower")],
        ["pin-org-cosmetics", () => drawTeardropPin(64, 78, "#e52592", "#e52592", "#ffffff", "cosmetics")],
        ["pin-org-pets", () => drawTeardropPin(64, 78, "#8e24aa", "#8e24aa", "#ffffff", "pets")],
        ["pin-org-home-goods", () => drawTeardropPin(64, 78, "#3f51b5", "#3f51b5", "#ffffff", "home-goods")],
        ["pin-org-kids", () => drawTeardropPin(64, 78, "#00897b", "#00897b", "#ffffff", "kids")],
        ["pin-cluster", () => drawTeardropPin(72, 88, "#ea4335", "#ea4335", "#ffffff", "cluster")],
        ["pin-osm", () => drawTeardropPin(54, 66, "#0284c7", "#0284c7", "#ffffff", "osm")],
        ["pin-selected", () => drawTeardropPin(74, 96, "#ea4335", "#ea4335", "#b31412", "selected")],
        ["pin-clicked", () => drawTeardropPin(72, 94, "#2b7de9", "#2b7de9", "#ffffff", "clicked")],
        ["pin-user", () => drawUserBlueDot(44)],
        ["pin-waypoint", () => drawWaypointBadge(34)]
    ];

    for (const [id, factory] of defs) {
        if (!state.map.hasImage(id)) {
            const img = factory();
            if (img) state.map.addImage(id, img, { pixelRatio: 2 });
        }
    }
}

export function ensureSupplementaryOverlays() {
    if (!state.map || !state.mapReady) return;

    if (!state.map.getSource(OVERLAY_VECTOR_SOURCE_ID)) {
        state.map.addSource(OVERLAY_VECTOR_SOURCE_ID, {
            type: "vector",
            tiles: ["https://tiles.versatiles.org/tiles/osm/{z}/{x}/{y}"],
            attribution: "&copy; OpenStreetMap contributors"
        });
    }

    addLayerIfMissing(
        {
            id: TRANSPORT_LAYER_ID,
            type: "line",
            source: OVERLAY_VECTOR_SOURCE_ID,
            "source-layer": "transportation",
            filter: ["in", ["coalesce", ["get", "class"], ""], ["literal", ["rail", "subway", "tram", "light_rail", "monorail"]]],
            paint: {
                "line-color": "#7c3aed",
                "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.8, 14, 1.8, 18, 3.2],
                "line-opacity": 0.72
            }
        },
        "route-casing"
    );

    addLayerIfMissing(
        {
            id: TRAFFIC_LAYER_ID,
            type: "line",
            source: OVERLAY_VECTOR_SOURCE_ID,
            "source-layer": "transportation",
            filter: ["in", ["coalesce", ["get", "class"], ""], ["literal", ["motorway", "trunk", "primary", "secondary"]]],
            paint: {
                "line-color": [
                    "match",
                    ["coalesce", ["get", "class"], ""],
                    "motorway",
                    "#ef4444",
                    "trunk",
                    "#f97316",
                    "primary",
                    "#f59e0b",
                    "#fbbf24"
                ],
                "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.6, 12, 1.6, 15, 2.8, 18, 4.8],
                "line-opacity": 0.6
            }
        },
        "route-casing"
    );
}

export function hideUnwantedPolygonLayers() {
    if (!state.map) return;
    const layers = state.map.getStyle()?.layers || [];
    for (const l of layers) {
        if (l.type !== "fill") continue;
        if (l.id === "zone-fill" || l.id === "country-fills" || l.id === "state-fills" || l.id === "smart-zone-fill" || l.id === "grid-fill") {
            continue;
        }
        if (!state.satelliteEnabled && (l.id.startsWith("water") || l.id === "land-forest" || l.id === "land-grass")) {
            continue;
        }
        state.map.setLayoutProperty(l.id, "visibility", "none");
    }
}

export function applyOverlayVisibility() {
    hideUnwantedPolygonLayers();
    setLayerVisibility("osm-poi-circles", state.showOrganizationsLayer);
    setLayerVisibility("organization-clusters", state.showOrganizationsLayer);
    setLayerVisibility("organization-circles", state.showOrganizationsLayer);
    setLayerVisibility("waypoint-circles", state.showOrganizationsLayer);
    setLayerVisibility("user-circle", state.showOrganizationsLayer);
    setLayerVisibility("selected-place-marker", state.showOrganizationsLayer);
    setLayerVisibility("route-casing", state.showRouteLayer);
    setLayerVisibility("route-line", state.showRouteLayer);
    const showReadonlyZones = state.showZoneLayer && !state.isPolygonDrawActive;
    setLayerVisibility("zone-fill", showReadonlyZones);
    setLayerVisibility("zone-line", showReadonlyZones);
    setLayerVisibility(TRANSPORT_LAYER_ID, state.showTransportLayer);
    setLayerVisibility(TRAFFIC_LAYER_ID, state.showTrafficLayer);
    setLayerVisibility("3d-buildings", true);
}

export function ensureSourcesAndLayers() {
    if (!state.map || !state.mapReady || state.isEnsuringLayers) return;

    state.isEnsuringLayers = true;
    try {
        if (!state.map.getSource("osm-pois")) {
            state.map.addSource("osm-pois", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        }
        if (!state.map.getSource(ORG_SOURCE_ID)) {
            state.map.addSource(ORG_SOURCE_ID, {
                type: "geojson",
                data: { type: "FeatureCollection", features: [] },
                cluster: true,
                clusterMaxZoom: 14,
                clusterRadius: 48
            });
        }
        if (!state.map.getSource(USER_SOURCE_ID)) {
            state.map.addSource(USER_SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        }
        if (!state.map.getSource(WAYPOINT_SOURCE_ID)) {
            state.map.addSource(WAYPOINT_SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        }
        if (!state.map.getSource(ROUTE_SOURCE_ID)) {
            state.map.addSource(ROUTE_SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        }
        if (!state.map.getSource(ZONE_SOURCE_ID)) {
            state.map.addSource(ZONE_SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        }
        if (!state.map.getSource(SELECTED_PLACE_SOURCE_ID)) {
            state.map.addSource(SELECTED_PLACE_SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        }

        // ── Colorful Globe / Boundaries (User request) ────────
        if (!state.map.getSource("world-countries")) {
            state.map.addSource("world-countries", {
                type: "geojson",
                data: "https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_110m_admin_0_countries.geojson"
            });
        }

        if (!state.map.getSource("world-states")) {
            state.map.addSource("world-states", {
                type: "geojson",
                data: "https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_50m_admin_1_states_provinces.geojson"
            });
        }

        // Add country fill layer
        addLayerIfMissing({
            id: "country-fills",
            type: "fill",
            source: "world-countries",
            paint: {
                "fill-color": [
                    "match",
                    ["get", "mapcolor7"],
                    1, "#ff9999", // soft red
                    2, "#ffcc99", // soft orange
                    3, "#ffff99", // soft yellow
                    4, "#b3ffb3", // soft green
                    5, "#b3ffff", // soft light blue
                    6, "#c2c2f0", // soft blue-purple
                    7, "#ffb3ff", // soft pink
                    "#e2e8f0"
                ],
                "fill-opacity": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    0, 0.45,
                    3, 0.45,
                    5, 0.0
                ]
            }
        }, "route-casing"); // insert under route lines

        // Add states / regions fill layer
        addLayerIfMissing({
            id: "state-fills",
            type: "fill",
            source: "world-states",
            paint: {
                "fill-color": [
                    "match",
                    ["%", ["abs", ["round", ["coalesce", ["get", "latitude"], 0]]], 8],
                    0, "#ffb3b3",
                    1, "#ffe0b3",
                    2, "#ffffcc",
                    3, "#d9ffd9",
                    4, "#d9ffff",
                    5, "#e6e6fa",
                    6, "#ffd9ec",
                    7, "#e0f2f1",
                    "#f1f5f9"
                ],
                "fill-opacity": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    3, 0.0,
                    5, 0.38,
                    8, 0.38,
                    10, 0.0
                ]
            }
        }, "route-casing");

        // Check active vector tile source and inject colorful city / district layers
        if (state.map.getSource("openmaptiles")) {
            // Dynamic colorful landuse polygons for dark mode
            addLayerIfMissing({
                id: "colorful-landuse-openmaptiles",
                type: "fill",
                source: "openmaptiles",
                "source-layer": "landuse",
                paint: {
                    "fill-color": [
                        "match", ["get", "class"],
                        "residential", "#fdf2f8", // soft pink
                        "commercial", "#eff6ff",  // soft blue
                        "industrial", "#f8fafc",  // soft slate
                        "retail", "#fffbeb",      // soft yellow
                        "park", "#d1fae5",        // soft emerald green
                        "cemetery", "#f0fdf4",
                        "hospital", "#fff1f2",
                        "school", "#fff7ed",
                        "#f8fafc"
                    ],
                    "fill-opacity": 0.45
                }
            }, "route-casing");

            // District boundaries lines (admin_level 6, 8, 10) for openmaptiles
            addLayerIfMissing({
                id: "district-boundaries-openmaptiles",
                type: "line",
                source: "openmaptiles",
                "source-layer": "boundary",
                filter: ["in", "admin_level", 6, 8, 10],
                paint: {
                    "line-color": [
                        "match", ["get", "admin_level"],
                        6, "#f97316", // orange
                        8, "#10b981", // green (district)
                        10, "#3b82f6", // blue (neighborhood)
                        "#94a3b8"
                    ],
                    "line-width": [
                        "match", ["get", "admin_level"],
                        6, 2,
                        8, 1.5,
                        10, 1,
                        1
                    ]
                }
            }, "route-casing");

            // Dynamic colorful background circles behind labels for dark mode
            addLayerIfMissing({
                id: "colorful-places-bg-openmaptiles",
                type: "circle",
                source: "openmaptiles",
                "source-layer": "place",
                filter: ["in", "class", "city", "town", "suburb", "neighbourhood"],
                paint: {
                    "circle-radius": [
                        "interpolate", ["linear"], ["zoom"],
                        4, ["match", ["get", "class"], "city", 3.5, "town", 2, 0],
                        8, ["match", ["get", "class"], "city", 6.5, "town", 5, "suburb", 3.5, 0],
                        12, ["match", ["get", "class"], "city", 11, "town", 9, "suburb", 7.5, "neighbourhood", 5, 0],
                        16, ["match", ["get", "class"], "city", 15, "town", 13, "suburb", 11.5, "neighbourhood", 9.5, 0]
                    ],
                    "circle-color": [
                        "match", ["get", "class"],
                        "city", "#ec4899",       // pink
                        "town", "#f97316",       // orange
                        "suburb", "#10b981",     // green
                        "neighbourhood", "#3b82f6", // blue
                        "#94a3b8"
                    ],
                    "circle-opacity": [
                        "interpolate", ["linear"], ["zoom"],
                        4, 0.15,
                        8, 0.35,
                        12, 0.45,
                        16, 0.55
                    ],
                    "circle-stroke-color": "#ffffff",
                    "circle-stroke-width": [
                        "interpolate", ["linear"], ["zoom"],
                        4, 0.5,
                        12, 1.5
                    ]
                }
            }, "route-casing");
        }

        if (state.map.getSource("versatiles-shortbread")) {
            // Dynamic colorful landuse polygons for light mode
            addLayerIfMissing({
                id: "colorful-landuse-shortbread",
                type: "fill",
                source: "versatiles-shortbread",
                "source-layer": "land",
                paint: {
                    "fill-color": [
                        "match", ["get", "kind"],
                        "residential", "#fdf2f8", // soft pink
                        "commercial", "#eff6ff",  // soft blue
                        "industrial", "#f8fafc",  // soft slate
                        "retail", "#fffbeb",      // soft yellow
                        "park", "#d1fae5",        // soft emerald green
                        "cemetery", "#f0fdf4",
                        "hospital", "#fff1f2",
                        "school", "#fff7ed",
                        "#f8fafc"
                    ],
                    "fill-opacity": 0.45
                }
            }, "route-casing");

            // District boundaries lines (admin_level 6, 8, 10) for shortbread
            addLayerIfMissing({
                id: "district-boundaries-shortbread",
                type: "line",
                source: "versatiles-shortbread",
                "source-layer": "boundaries",
                filter: ["in", "admin_level", 6, 8, 10],
                paint: {
                    "line-color": [
                        "match", ["get", "admin_level"],
                        6, "#f97316", // orange
                        8, "#10b981", // green (district)
                        10, "#3b82f6", // blue (neighborhood)
                        "#94a3b8"
                    ],
                    "line-width": [
                        "match", ["get", "admin_level"],
                        6, 2,
                        8, 1.5,
                        10, 1,
                        1
                    ]
                }
            }, "route-casing");

            // Dynamic colorful background circles behind labels for light mode
            addLayerIfMissing({
                id: "colorful-places-bg-shortbread",
                type: "circle",
                source: "versatiles-shortbread",
                "source-layer": "place_labels",
                filter: ["in", "kind", "city", "town", "village", "suburb", "quarter", "neighbourhood"],
                paint: {
                    "circle-radius": [
                        "interpolate", ["linear"], ["zoom"],
                        4, ["match", ["get", "kind"], "city", 3.5, "town", 2, 0],
                        8, ["match", ["get", "kind"], "city", 6.5, "town", 5, "suburb", 3.5, 0],
                        12, ["match", ["get", "kind"], "city", 11, "town", 9, "suburb", 7.5, "quarter", 6, "neighbourhood", 5, 0],
                        16, ["match", ["get", "kind"], "city", 15, "town", 13, "suburb", 11.5, "quarter", 10.5, "neighbourhood", 9.5, 0]
                    ],
                    "circle-color": [
                        "match", ["get", "kind"],
                        "city", "#ec4899",       // pink
                        "town", "#f97316",       // orange
                        "suburb", "#10b981",     // green (district)
                        "quarter", "#14b8a6",    // teal
                        "neighbourhood", "#3b82f6", // blue (neighborhood)
                        "#94a3b8"
                    ],
                    "circle-opacity": [
                        "interpolate", ["linear"], ["zoom"],
                        4, 0.15,
                        8, 0.35,
                        12, 0.45,
                        16, 0.55
                    ],
                    "circle-stroke-color": "#ffffff",
                    "circle-stroke-width": [
                        "interpolate", ["linear"], ["zoom"],
                        4, 0.5,
                        12, 1.5
                    ]
                }
            }, "route-casing");
        }

        ensurePinImages();
        ensureSupplementaryOverlays();

        const buildingHeightExpr = [
            "coalesce",
            ["get", "render_height"],
            ["get", "height"],
            ["*", ["coalesce", ["get", "building:levels"], ["get", "levels"], 1], 3.5]
        ];
        const buildingMinHeightExpr = [
            "coalesce",
            ["get", "render_min_height"],
            ["get", "min_height"],
            0
        ];

        const existingBuildingLayer = state.map.getStyle()?.layers?.find(
            (l) => l.type === "fill" && (l["source-layer"] === "buildings" || l["source-layer"] === "building")
        );
        const styleSources = state.map.getStyle()?.sources || {};
        const existingVectorSourceId = Object.keys(styleSources).find(
            (key) => styleSources[key]?.type === "vector"
        );
        const buildingsSourceId = existingBuildingLayer?.source || existingVectorSourceId || "3d-buildings-vector";
        const buildingsSourceLayer = existingBuildingLayer?.["source-layer"] || "buildings";

        if (!existingBuildingLayer && !existingVectorSourceId && !state.map.getSource("3d-buildings-vector")) {
            state.map.addSource("3d-buildings-vector", {
                type: "vector",
                tiles: ["https://tiles.versatiles.org/tiles/osm/{z}/{x}/{y}"],
                minzoom: 0,
                maxzoom: 14,
                attribution: "&copy; OpenStreetMap contributors"
            });
        }

        const buildingColorExpr = [
            "interpolate",
            ["linear"],
            buildingHeightExpr,
            0, "#00ffd0",
            16, "#aaff00",
            50, "#ff8c00",
            125, "#b700ff",
            250, "#00d0ff"
        ];

        addLayerIfMissing({
            id: "3d-buildings",
            type: "fill-extrusion",
            source: buildingsSourceId,
            "source-layer": buildingsSourceLayer,
            minzoom: 15,
            paint: {
                "fill-extrusion-color": buildingColorExpr,
                "fill-extrusion-height": buildingHeightExpr,
                "fill-extrusion-base": buildingMinHeightExpr,
                "fill-extrusion-opacity": 0.78
            }
        });

        addLayerIfMissing({
            id: "zone-fill",
            type: "fill",
            source: ZONE_SOURCE_ID,
            layout: {
                visibility: (state.showZoneLayer && !state.isPolygonDrawActive) ? "visible" : "none"
            },
            paint: {
                "fill-color": [
                    "coalesce",
                    ["get", "color"],
                    [
                        "match",
                        ["coalesce", ["get", "zoneIndex"], 0],
                        0, "#22c55e",
                        1, "#f97316",
                        2, "#3b82f6",
                        3, "#a855f7",
                        "#f97316"
                    ]
                ],
                "fill-opacity": 0.34
            }
        });

        addLayerIfMissing({
            id: "zone-line",
            type: "line",
            source: ZONE_SOURCE_ID,
            layout: {
                visibility: (state.showZoneLayer && !state.isPolygonDrawActive) ? "visible" : "none"
            },
            paint: {
                "line-color": [
                    "coalesce",
                    ["get", "color"],
                    [
                        "match",
                        ["coalesce", ["get", "zoneIndex"], 0],
                        0, "#16a34a",
                        1, "#ea580c",
                        2, "#2563eb",
                        3, "#9333ea",
                        "#ea580c"
                    ]
                ],
                "line-width": 4
            }
        });

        addLayerIfMissing({
            id: "route-casing",
            type: "line",
            source: ROUTE_SOURCE_ID,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": "#ffffff", "line-width": 10 }
        });

        addLayerIfMissing({
            id: "route-line",
            type: "line",
            source: ROUTE_SOURCE_ID,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": state.routeColor, "line-width": 6 }
        });

        const darkTheme = isDarkMapTheme();
        const labelColor = darkTheme ? "#e8eaed" : "#1f2937";
        const labelHalo = darkTheme ? "#212121" : "#ffffff";

        addLayerIfMissing({
            id: "osm-poi-circles",
            type: "symbol",
            source: "osm-pois",
            minzoom: 14,
            layout: {
                "icon-image": "pin-osm",
                "icon-anchor": "bottom",
                "icon-allow-overlap": true,
                "icon-size": 1,
                "text-field": ["coalesce", ["get", "name"], ""],
                "text-font": ["noto_sans_regular"],
                "text-size": 11.5,
                "text-variable-anchor": ["left", "right"],
                "text-radial-offset": 0.85,
                "text-max-width": 10,
                "text-optional": true
            },
            paint: {
                "text-color": labelColor,
                "text-halo-color": labelHalo,
                "text-halo-width": 1.6,
                "text-opacity": ["step", ["zoom"], 0, 15, 1]
            }
        });

        addLayerIfMissing({
            id: "organization-clusters",
            type: "symbol",
            source: ORG_SOURCE_ID,
            filter: ["has", "point_count"],
            layout: {
                "icon-image": "pin-cluster",
                "icon-anchor": "bottom",
                "icon-size": [
                    "step",
                    ["get", "point_count"],
                    0.92,
                    15, 1.05,
                    50, 1.20
                ],
                "icon-allow-overlap": true,
                "text-field": ["get", "point_count_abbreviated"],
                "text-font": ["noto_sans_bold"],
                "text-size": [
                    "step",
                    ["get", "point_count"],
                    11,
                    15, 11.5,
                    50, 12
                ],
                "text-anchor": "center",
                "text-offset": [
                    "step",
                    ["get", "point_count"],
                    ["literal", [0, -2.36]],
                    15, ["literal", [0, -2.58]],
                    50, ["literal", [0, -2.82]]
                ],
                "text-allow-overlap": true,
                "text-ignore-placement": true
            },
            paint: {
                "text-color": "#ffffff"
            }
        });

        addLayerIfMissing({
            id: "organization-circles",
            type: "symbol",
            source: ORG_SOURCE_ID,
            filter: ["!", ["has", "point_count"]],
            layout: {
                "icon-image": [
                    "match",
                    ["coalesce", ["get", "tag"], "default"],
                    "restaurant", "pin-org-restaurant",
                    "store", "pin-org-store",
                    "pharmacy", "pin-org-pharmacy",
                    "flower", "pin-org-flower",
                    "cosmetics", "pin-org-cosmetics",
                    "pets", "pin-org-pets",
                    "home-goods", "pin-org-home-goods",
                    "kids", "pin-org-kids",
                    "pin-org"
                ],
                "icon-anchor": "bottom",
                "icon-allow-overlap": true,
                "icon-size": 1,
                "text-field": ["step", ["zoom"], "", 14, ["coalesce", ["get", "title"], ""]],
                "text-font": ["noto_sans_bold"],
                "text-size": 11.5,
                "text-variable-anchor": ["left", "right"],
                "text-radial-offset": 0.85,
                "text-max-width": 11,
                "text-optional": true
            },
            paint: {
                "text-color": ["coalesce", ["get", "color"], labelColor],
                "text-halo-color": labelHalo,
                "text-halo-width": 1.6
            }
        });

        addLayerIfMissing({
            id: "waypoint-circles",
            type: "symbol",
            source: WAYPOINT_SOURCE_ID,
            layout: {
                "icon-image": "pin-waypoint",
                "icon-anchor": "center",
                "icon-allow-overlap": true
            }
        });

        addLayerIfMissing({
            id: "user-circle",
            type: "symbol",
            source: USER_SOURCE_ID,
            layout: {
                "icon-image": "pin-user",
                "icon-anchor": "center",
                "icon-allow-overlap": true
            }
        });

        addLayerIfMissing({
            id: "selected-place-marker",
            type: "symbol",
            source: SELECTED_PLACE_SOURCE_ID,
            layout: {
                "icon-image": [
                    "match",
                    ["coalesce", ["get", "kind"], "selected"],
                    "clicked", "pin-clicked",
                    "pin-selected"
                ],
                "icon-anchor": "bottom",
                "icon-allow-overlap": true,
                "text-field": ["coalesce", ["get", "title"], ""],
                "text-font": ["noto_sans_bold"],
                "text-size": 12,
                "text-variable-anchor": ["left", "right", "top", "bottom"],
                "text-radial-offset": 1.15,
                "text-max-width": 12,
                "text-optional": true
            },
            paint: {
                "text-color": "#ea4335",
                "text-halo-color": labelHalo,
                "text-halo-width": 1.8
            }
        });

        if (!state.map.__orgClickHandlerAttached) {
            state.map.on("click", "organization-clusters", async (event) => {
                const feature = event?.features?.[0];
                const clusterId = feature?.properties?.cluster_id;
                if (clusterId === undefined || clusterId === null) return;
                const source = state.map.getSource(ORG_SOURCE_ID);
                if (!source || typeof source.getClusterExpansionZoom !== "function") return;
                try {
                    const zoom = await source.getClusterExpansionZoom(clusterId);
                    const coords = feature?.geometry?.coordinates;
                    if (Array.isArray(coords) && coords.length >= 2) {
                        state.map.easeTo({ center: coords, zoom: Number(zoom) || 14, duration: 280 });
                    }
                } catch { }
            });

            state.map.on("mouseenter", "organization-clusters", () => {
                state.map.getCanvas().style.cursor = "pointer";
            });

            state.map.on("mouseleave", "organization-clusters", () => {
                state.map.getCanvas().style.cursor = "";
            });

            state.map.on("click", "organization-circles", (event) => {
                const feature = event?.features?.[0];
                if (!feature) return;

                const markerId = String(feature?.properties?.id || "").trim();
                if (markerId && state.activeDotNetRef?.invokeMethodAsync) {
                    state.activeDotNetRef.invokeMethodAsync("OnMapMarkerClickedById", markerId).catch(() => { });
                }
            });

            state.map.on("mouseenter", "organization-circles", () => {
                state.map.getCanvas().style.cursor = "pointer";
            });

            state.map.on("mouseleave", "organization-circles", () => {
                state.map.getCanvas().style.cursor = "";
            });

            state.map.__orgClickHandlerAttached = true;
        }

        if (!state.map.__mapClickHandlerAttached) {
            state.map.on("click", (event) => {
                // Skip if drawing a polygon
                if (state.isPolygonDrawActive) return;

                // Skip if click was on an organization marker
                const orgFeatures = state.map.queryRenderedFeatures(event.point, {
                    layers: ["organization-circles", "organization-clusters", "osm-poi-circles"]
                });
                if (orgFeatures && orgFeatures.length > 0) {
                    const osmFeat = orgFeatures.find((f) => f.layer?.id === "osm-poi-circles");
                    if (osmFeat && !orgFeatures.some((f) => f.layer?.id === "organization-circles")) {
                        const coords = osmFeat.geometry?.coordinates;
                        if (Array.isArray(coords) && coords.length >= 2 && state.activeDotNetRef?.invokeMethodAsync) {
                            state.activeDotNetRef.invokeMethodAsync("OnMapClickedAtPoint", Number(coords[1]), Number(coords[0])).catch(() => { });
                        }
                    }
                    return;
                }

                // Skip if click was on a waypoint
                const waypointFeatures = state.map.queryRenderedFeatures(event.point, {
                    layers: ["waypoint-circles"]
                });
                if (waypointFeatures && waypointFeatures.length > 0) return;

                const { lat, lng } = event.lngLat;
                updateClickedPointMarker(lng, lat);

                if (state.activeDotNetRef?.invokeMethodAsync) {
                    state.activeDotNetRef
                        .invokeMethodAsync("OnMapClickedAtPoint", lat, lng)
                        .catch(() => { });
                }
            });
            state.map.__mapClickHandlerAttached = true;
        }

        if (!state.map.__waypointDragHandlerAttached) {
            let isDragging = false;
            let dragFeatureIndex = null;

            const onMouseMove = (e) => {
                if (!isDragging || dragFeatureIndex === null) return;
                const coords = e.lngLat;

                if (state.waypointGeoJson && state.waypointGeoJson.features) {
                    const feature = state.waypointGeoJson.features[dragFeatureIndex];
                    if (feature && feature.geometry) {
                        feature.geometry.coordinates = [coords.lng, coords.lat];
                        syncWaypoints();
                    }
                }
            };

            const onMouseUp = (e) => {
                if (!isDragging) return;
                isDragging = false;

                state.map.off("mousemove", onMouseMove);
                state.map.getCanvas().style.cursor = "";

                const coords = e.lngLat;
                if (dragFeatureIndex !== null && state.activeDotNetRef?.invokeMethodAsync) {
                    state.activeDotNetRef
                        .invokeMethodAsync("OnWaypointDragEnd", dragFeatureIndex, coords.lat, coords.lng)
                        .catch(() => { });
                }
                dragFeatureIndex = null;
            };

            // Touch Drag Helpers for Mobile
            const onTouchMove = (e) => {
                if (!isDragging || dragFeatureIndex === null) return;
                const coords = e.lngLat;

                if (state.waypointGeoJson && state.waypointGeoJson.features) {
                    const feature = state.waypointGeoJson.features[dragFeatureIndex];
                    if (feature && feature.geometry) {
                        feature.geometry.coordinates = [coords.lng, coords.lat];
                        syncWaypoints();
                    }
                }
            };

            const onTouchEnd = (e) => {
                if (!isDragging) return;
                isDragging = false;

                state.map.off("touchmove", onTouchMove);
                if (state.map.dragPan) state.map.dragPan.enable();

                const coords = e.lngLat;
                if (dragFeatureIndex !== null && state.activeDotNetRef?.invokeMethodAsync) {
                    state.activeDotNetRef
                        .invokeMethodAsync("OnWaypointDragEnd", dragFeatureIndex, coords.lat, coords.lng)
                        .catch(() => { });
                }
                dragFeatureIndex = null;
            };

            state.map.on("mouseenter", "waypoint-circles", () => {
                state.map.getCanvas().style.cursor = "move";
            });

            state.map.on("mouseleave", "waypoint-circles", () => {
                if (!isDragging) {
                    state.map.getCanvas().style.cursor = "";
                }
            });

            state.map.on("mousedown", "waypoint-circles", (e) => {
                e.preventDefault();

                const features = state.map.queryRenderedFeatures(e.point, {
                    layers: ["waypoint-circles"]
                });

                if (features.length > 0) {
                    isDragging = true;
                    const idStr = features[0].properties?.id || "";
                    dragFeatureIndex = parseInt(idStr.replace("waypoint-", ""), 10);

                    state.map.getCanvas().style.cursor = "grabbing";

                    state.map.on("mousemove", onMouseMove);
                    state.map.once("mouseup", onMouseUp);
                }
            });

            state.map.on("touchstart", "waypoint-circles", (e) => {
                if (e.points && e.points.length !== 1) return;

                e.preventDefault();
                if (state.map.dragPan) state.map.dragPan.disable();

                const features = state.map.queryRenderedFeatures(e.point, {
                    layers: ["waypoint-circles"]
                });

                if (features.length > 0) {
                    isDragging = true;
                    const idStr = features[0].properties?.id || "";
                    dragFeatureIndex = parseInt(idStr.replace("waypoint-", ""), 10);

                    state.map.on("touchmove", onTouchMove);
                    state.map.once("touchend", onTouchEnd);
                }
            });

            state.map.__waypointDragHandlerAttached = true;
        }

        if (!state.map.__mapMoveHandlerAttached) {
            let lastInteractionAt = 0;
            state.map.on("dragstart", () => {
                const now = performance.now();
                if (now - lastInteractionAt < 2000) return;
                lastInteractionAt = now;
                if (state.activeDotNetRef?.invokeMethodAsync) {
                    state.activeDotNetRef
                        .invokeMethodAsync("OnMapUserInteraction")
                        .catch(() => { });
                }
            });
            state.map.__mapMoveHandlerAttached = true;
        }

        syncAllSources();
        applyOverlayVisibility();
    } finally {
        state.isEnsuringLayers = false;
    }
}

export function setOsmPois(geoJson) {
    if (state.map && !state.mapReady && typeof state.map.isStyleLoaded === "function" && state.map.isStyleLoaded()) {
        state.mapReady = true;
        ensureSourcesAndLayers();
    }
    state.osmPoiGeoJson = geoJson;
    syncOsmPois();
}

export function setOrganizations(geoJson) {
    state.setOrganizationsCallCount += 1;

    if (state.map && !state.mapReady && typeof state.map.isStyleLoaded === "function" && state.map.isStyleLoaded()) {
        state.mapReady = true;
        ensureSourcesAndLayers();
    }

    state.organizationGeoJson = geoJson;
    state.lastSetOrganizationsCount = geoJson?.features?.length || 0;
    syncOsmPois();
    syncOrganizations();
}

export function setUserLocation(geoJson) {
    state.userLocationGeoJson = geoJson;
    syncUser();
}

export function setSelectedPlace(geoJson) {
    state.selectedPlaceGeoJson = geoJson;
    syncSelectedPlace();
    if (state.map && state.map.getLayer("organization-circles")) {
        const selectedOrgId = geoJson?.features?.[0]?.properties?.selectedOrgId;
        if (selectedOrgId) {
            state.map.setFilter("organization-circles", ["all", ["!", ["has", "point_count"]], ["!=", ["get", "id"], String(selectedOrgId)]]);
        } else {
            state.map.setFilter("organization-circles", ["!", ["has", "point_count"]]);
        }
    }
}


export function setWaypoints(geoJson) {
    state.waypointGeoJson = geoJson;
    syncWaypoints();
}

export function drawRoute(geoJson, color = "#1d4ed8") {
    state.routeGeoJson = geoJson;
    state.routeColor = String(color || "#1d4ed8");
    syncRoute();
}


export function showDeliveryZone(geoJson) {
    state.zoneSetCallCount += 1;
    state.lastZoneInputCount = geoJson?.features?.[0]?.geometry?.coordinates?.[0]?.length || 0;
    state.zoneGeoJson = geoJson;
    syncZone();
}


export async function centerOnLocation(longitude, latitude, zoom = 16) {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return;
    state.map.easeTo({ center: [Number(longitude), Number(latitude)], zoom: Number(zoom), duration: 250 });
}

export async function centerOnLocationWithHeading(longitude, latitude, headingDegrees, zoom = 16) {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return;

    const hasHeading = Number.isFinite(headingDegrees) && headingDegrees >= 0;
    state.map.easeTo({
        center: [Number(longitude), Number(latitude)],
        zoom: Number(zoom),
        bearing: hasHeading ? -Number(headingDegrees) : state.map.getBearing(),
        duration: 250
    });
}

export async function adjustZoom(delta) {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return;

    const nextZoom = Math.min(20, Math.max(2, (state.map.getZoom() ?? 12) + Number(delta || 0)));
    state.map.easeTo({ zoom: nextZoom, duration: 220 });
}

export async function setOverlayVisibility(showOrgs, showRt, showZn, showTrans, showTraf) {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return;

    state.showOrganizationsLayer = showOrgs !== false;
    state.showRouteLayer = showRt !== false;
    state.showZoneLayer = showZn !== false;
    state.showTransportLayer = showTrans === true;
    state.showTrafficLayer = showTraf === true;

    ensureSourcesAndLayers();
    applyOverlayVisibility();
}

export async function fitToBounds(minLng, minLat, maxLng, maxLat, padding = 60, maxZoom = 16) {
    await ensureMap(state.activeStyleUrl);
    if (!state.map) return;

    const basePadding = Number(padding) || 60;
    const panelElement = document.querySelector('.map-controls-panel');
    const panelWidth = panelElement instanceof HTMLElement ? panelElement.offsetWidth : 0;
    const leftPadding = panelWidth > 0 ? panelWidth + 24 : basePadding;

    state.map.fitBounds(
        [
            [Number(minLng), Number(minLat)],
            [Number(maxLng), Number(maxLat)]
        ],
        {
            padding: { top: basePadding, right: basePadding, bottom: basePadding, left: leftPadding },
            duration: 280,
            maxZoom: Number(maxZoom) || 16
        }
    );
}

// ── Clicked point marker & popup ────────────────────────
function updateClickedPointMarker(lng, lat) {
    const geoJson = {
        type: "FeatureCollection",
        features: [{
            type: "Feature",
            geometry: { type: "Point", coordinates: [lng, lat] },
            properties: { kind: "clicked" }
        }]
    };
    state.selectedPlaceGeoJson = geoJson;
    syncSelectedPlace();
}

function showClickedPointPopup(lng, lat) {
    if (!state.map || !window.maplibregl?.Popup) return;

    if (state._clickedPointPopup) {
        state._clickedPointPopup.remove();
        state._clickedPointPopup = null;
    }

    const coordText = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    const html = `<div class="map-click-popup" id="map-click-popup">
        <div class="click-popup-coords">${coordText}</div>
        <div class="click-popup-address" id="click-popup-address">Определение адреса…</div>
        <div class="click-popup-actions">
            <button class="click-popup-btn" data-action="route-here">Маршрут сюда</button>
            <button class="click-popup-btn click-popup-btn-secondary" data-action="add-waypoint">Добавить точку</button>
        </div>
    </div>`;

    state._clickedPointPopup = new window.maplibregl.Popup({
        closeButton: true, closeOnClick: true, maxWidth: "260px"
    })
        .setLngLat([lng, lat])
        .setHTML(html)
        .addTo(state.map);

    const popupEl = state._clickedPointPopup.getElement();
    popupEl?.addEventListener("click", (e) => {
        const action = e.target?.getAttribute?.("data-action");
        if (!action || !state.activeDotNetRef?.invokeMethodAsync) return;
        if (action === "route-here") {
            state.activeDotNetRef.invokeMethodAsync("OnMapClickRouteHere", lat, lng).catch(() => { });
            state._clickedPointPopup?.remove();
        } else if (action === "add-waypoint") {
            state.activeDotNetRef.invokeMethodAsync("OnMapClickAddWaypoint", lat, lng).catch(() => { });
            state._clickedPointPopup?.remove();
        }
    });
}

export function updateClickedPointAddress(address) {
    const el = document.getElementById("click-popup-address");
    if (el) el.textContent = address || "";
}

export function clearClickedPoint() {
    if (state._clickedPointPopup) {
        state._clickedPointPopup.remove();
        state._clickedPointPopup = null;
    }
    state.selectedPlaceGeoJson = { type: "FeatureCollection", features: [] };
    syncSelectedPlace();
}
