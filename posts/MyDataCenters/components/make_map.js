const mapboxCDN = "https://api.mapbox.com/mapbox-gl-js/v3.37.0";

function load_asset(element, url) {
  return new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = reject;
    if (element.tagName === "LINK") {
      element.rel = "stylesheet";
      element.href = url;
    } else {
      element.src = url;
    }
    document.head.append(element);
  });
}

async function load_mapbox() {
  await Promise.all([
    load_asset(document.createElement("link"), mapboxCDN + "/mapbox-gl.css"),
    load_asset(document.createElement("script"), mapboxCDN + "/mapbox-gl.js")
  ]);
  return window.mapboxgl;
}

export async function make_map(id, centers, invalidation) {
  const container = document.getElementById(id);
  const token = container.dataset.mapboxToken;
  let map, timer, disposed = false, usingFallback = false;
  const view = {satellite: false, slug: ""};

  invalidation.then(() => {
    disposed = true;
    clearTimeout(timer);
    map?.remove();
  });

  async function fallback() {
    if (disposed || usingFallback) return;
    usingFallback = true;
    clearTimeout(timer);
    if (map) {
      view.camera = {center: map.getCenter().toArray(), zoom: map.getZoom()};
      map.remove();
      map = null;
    }
    container.replaceChildren();
    try {
      const libre = await import("https://unpkg.com/maplibre-gl@6.23.1/dist/maplibre-gl.mjs");
      if (!disposed) map = draw_map(libre, container, centers, view);
    } catch {
      if (!disposed) container.textContent = "The map could not be loaded.";
    }
    return map;
  }

  if (!token) return fallback();
  timer = setTimeout(fallback, 15000);
  try {
    const gl = await load_mapbox();
    if (disposed || usingFallback) return;
    map = draw_map(gl, container, centers, view, token);
    map.once("load", () => { clearTimeout(timer); timer = null; });
    map.on("error", ({error, sourceId}) => {
      // Ignore isolated tile failures once the base map is usable.
      if ((timer && !map?.isStyleLoaded()) || sourceId === "satellite" ||
          [401, 403, 429].includes(error?.status)) fallback();
    });
    return map;
  } catch {
    return fallback();
  }
}

function draw_map(gl, container, centers, view, token) {
  const bounds = new gl.LngLatBounds();
  for (const {lon, lat} of centers) bounds.extend([lon, lat]);

  const fitBoundsOptions = {
    padding: {top: 100, bottom: 60, left: 76, right: 76},
    maxZoom: 13
  };
  const map = new gl.Map({
    container,
    ...(token ? {accessToken: token, style: "mapbox://styles/mapbox/light-v11"}
              : {style: "https://tiles.openfreemap.org/styles/positron"}),
    ...(view.camera ?? {bounds}),
    fitBoundsOptions,
    scrollZoom: true,
    dragRotate: false
  });
  map.addControl(new gl.NavigationControl({showCompass: false}), "top-right");

  map.once("load", () => {
    const controls = document.createElement("div");
    controls.className = token ? "mapboxgl-ctrl" : "maplibregl-ctrl";
    controls.append(make_basemap_switch(map, view, Boolean(token)));
    controls.append(make_center_select(map, view, centers, bounds, fitBoundsOptions));
    map.addControl({onAdd: () => controls, onRemove: () => controls.remove()}, "top-left");
  });

  for (const center of centers) {
    const {slug, city, lon, lat} = center;
    // Keep the two New York labels on opposite sides of their locations.
    const west = slug === "NYC1";
    const button = document.createElement("button");
    button.type = "button";
    button.className = west ? "center-label west" : "center-label";
    button.textContent = slug;
    button.setAttribute("aria-label", `${slug}, ${city}`);

    const popup = new gl.Popup({offset: 20})
      .setDOMContent(make_details(center));

    new gl.Marker({element: button, anchor: west ? "right" : "left"})
      .setLngLat([lon, lat])
      .setPopup(popup)
      .addTo(map);
  }

  return map;
}

function add_libre_sources(map) {
  map.addSource("satellite", {
    type: "raster",
    tiles: ["https://tiles.versatiles.org/tiles/satellite-raster/{z}/{x}/{y}"],
    tileSize: 512,
    maxzoom: 12,
    attribution: '<a href="https://versatiles.org/sources/">VersaTiles sources</a>'
  });

  // Supplement the global mosaic around the US sites without covering Toronto.
  map.addSource("aerial", {
    type: "raster",
    tiles: ["https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"],
    tileSize: 256,
    bounds: [-86, 32, -72, 42],
    maxzoom: 16,
    attribution: "USDA, USGS The National Map"
  });
}

function make_basemap_switch(map, view, isMapbox) {
  if (isMapbox) {
    map.addSource("satellite", {type: "raster", url: "mapbox://mapbox.satellite", tileSize: 256});
  } else {
    add_libre_sources(map);
  }

  const layers = isMapbox ? ["satellite"] : ["satellite", "aerial"];
  for (const id of layers) {
    map.addLayer({
      id, type: "raster", source: id,
      minzoom: id === "aerial" ? 12 : 0,
      layout: {visibility: view.satellite ? "visible" : "none"}
    });
  }

  const group = document.createElement("div");
  group.className = "basemap-switch";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Base map");
  for (const label of ["Map", "Satellite"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String((label === "Satellite") === view.satellite));
    button.addEventListener("click", () => {
      view.satellite = label === "Satellite";
      const visibility = view.satellite ? "visible" : "none";
      for (const id of layers) map.setLayoutProperty(id, "visibility", visibility);
      for (const item of group.children) item.setAttribute("aria-pressed", String(item === button));
    });
    group.append(button);
  }
  return group;
}

function make_center_select(map, view, centers, bounds, fitBoundsOptions) {
  const select = document.createElement("select");
  select.className = "center-select";
  select.setAttribute("aria-label", "Fly to a data center");
  select.append(new Option("---", ""));
  for (const {slug, city} of centers) {
    select.append(new Option(`${slug} · ${city}`, slug));
  }
  select.value = view.slug;
  select.addEventListener("change", () => {
    view.slug = select.value;
    const center = centers.find(d => d.slug === view.slug);
    if (center) {
      map.flyTo({center: [center.lon, center.lat], zoom: 16, duration: 3600});
    } else {
      map.fitBounds(bounds, {...fitBoundsOptions, duration: 3600});
    }
  });
  return select;
}

function make_details(center) {
  const details = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = `${center.slug} · ${center.city}`;
  details.append(title);

  for (const line of [
    center.host,
    `${center.square_feet.toLocaleString("en-US")} sq ft · ${center.capacity_mw} MW`,
    `DigitalOcean since ${center.digitalocean_launch_year}`
  ]) {
    const row = document.createElement("div");
    row.textContent = line;
    details.append(row);
  }
  return details;
}
