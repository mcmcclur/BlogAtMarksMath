const mapboxCDN = "https://api.mapbox.com/mapbox-gl-js/v3.37.0";

// Both maps share one Mapbox download; a failed load fails every map alike.
let mapbox_loading;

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

function load_mapbox() {
  mapbox_loading ??= Promise.all([
    load_asset(document.createElement("link"), mapboxCDN + "/mapbox-gl.css"),
    load_asset(document.createElement("script"), mapboxCDN + "/mapbox-gl.js")
  ]).then(() => window.mapboxgl);
  return mapbox_loading;
}

// Short tags keep the dense AI map readable; unknown companies show their name.
const company_codes = {
  "CoreWeave": "CRWV",
  "Microsoft": "MSFT",
  "Oracle": "ORCL"
};

// Dot fill reports the roster confidence; anything else keeps the default dot.
const confidence_colors = {
  speculative: "#E9C46A",
  likely: "#79B49D",
  confident: "#7299C6"
};

// Dot area is proportional to capacity; the floor keeps small sites clickable.
function dot_size(mw) {
  return Math.max(8, Math.min(36, Math.sqrt(Number(mw) || 0)));
}

// Each entry maps a CSV schema to the shared marker, dropdown and popup code.
const digitalocean = {
  select_label: "Fly to a data center",
  filter: () => true,
  title: center => `${center.slug} · ${center.city}`,
  option: center => `${center.slug} · ${center.city}`,
  label: center => center.slug,
  anchor: center => center.slug === "NYC1" ? "right" : "left",
  capacity: center => center.capacity_mw,
  detail_zoom: 16,
  lines: center => [
    center.host,
    `${center.square_feet.toLocaleString("en-US")} sq ft · ${center.capacity_mw} MW`,
    `DigitalOcean since ${center.digitalocean_launch_year}`
  ],
  // Markdown blocks rendered below the rows; only NYC1 carries one.
  note: center => center.slug === "NYC1"
    ? "---\n\nNot AI data center. It does house WebHosting and happens to be the home of MarksMath.org."
    : null
};

const ai = {
  select_label: "Fly to an AI data center",
  // The directory is global; this post only maps the US sites.
  filter: center => center.country === "United States",
  title: center => center.name,
  option: center => `${center.name} · ${center.city}`,
  label: center => company_codes[center.Company] ?? center.Company,
  anchor: () => "left",
  capacity: center => center.Capacity,
  detail_zoom: 14,
  // Dense US clusters collide below this zoom, so only the dots show.
  label_zoom: 6,
  dot_color: center => confidence_colors[center.Confidence],
  // Sites that are not AI ready until 2027 or later get a muted red outline.
  stroke: center => Number(center.AI_Ready) >= 2027 ? "#D98282" : null,
  lines: center => [
    `Location: ${[center.city, center.state].filter(Boolean).join(", ")}`,
    `Company: ${center.Company}`,
    `Confidence: ${center.Confidence}`,
    `Capacity: ${center.Capacity} MW`,
    `AI Ready: ${center.AI_Ready}`
  ]
};

export function make_map(id, centers, invalidation) {
  return build_map(id, centers, invalidation, digitalocean);
}

export function make_ai_map(id, centers, invalidation) {
  return build_map(id, centers, invalidation, ai);
}

async function build_map(id, centers, invalidation, spec) {
  const container = document.getElementById(id);
  const token = container.dataset.mapboxToken;
  const sites = centers.filter(spec.filter);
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
      if (!disposed) map = draw_map(libre, container, sites, view, spec);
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
    map = draw_map(gl, container, sites, view, spec, token);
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

function draw_map(gl, container, centers, view, spec, token) {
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

  let select;

  const fly_to = center => {
    view.slug = center.slug;
    if (select) select.value = center.slug;
    map.flyTo({center: [center.lon, center.lat], zoom: spec.detail_zoom, duration: 3600});
  };

  map.once("load", () => {
    const controls = document.createElement("div");
    controls.className = token ? "mapboxgl-ctrl" : "maplibregl-ctrl";
    controls.append(make_basemap_switch(map, view, Boolean(token)));
    select = make_center_select(map, view, centers, bounds, fitBoundsOptions, spec, fly_to);
    controls.append(select);
    map.addControl({onAdd: () => controls, onRemove: () => controls.remove()}, "top-left");
  });

  for (const center of centers) {
    const {lon, lat} = center;
    // Keep the two New York labels on opposite sides of their locations.
    const west = spec.anchor(center) === "right";
    const button = document.createElement("button");
    button.type = "button";
    button.className = west ? "center-label west" : "center-label";
    button.setAttribute("aria-label", spec.title(center));
    // Dot area tracks power capacity, so the diameter tracks its square root.
    button.style.setProperty("--dot", `${dot_size(spec.capacity(center)).toFixed(1)}px`);

    // The dot stays visible when dense clusters hide their tags.
    const dot = document.createElement("span");
    dot.className = "center-dot";
    const fill = spec.dot_color?.(center);
    if (fill) dot.style.setProperty("--dot-fill", fill);
    const stroke = spec.stroke?.(center);
    if (stroke) button.style.setProperty("--stroke", stroke);
    const text = document.createElement("span");
    text.className = "center-text";
    text.textContent = spec.label(center);
    button.append(dot, text);

    // A dot click zooms in; the tag keeps opening the popup.
    dot.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      fly_to(center);
    });

    const popup = new gl.Popup({offset: 20, maxWidth: "min(20rem, 78vw)"})
      .setDOMContent(make_details(center, spec));

    new gl.Marker({element: button, anchor: west ? "right" : "left"})
      .setLngLat([lon, lat])
      .setPopup(popup)
      .addTo(map);
  }

  if (spec.label_zoom) {
    const toggle_labels = () => {
      container.classList.toggle("labels-hidden", map.getZoom() < spec.label_zoom);
    };
    map.on("zoom", toggle_labels);
    toggle_labels();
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
    bounds: [-125, 24, -66, 50],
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

function make_center_select(map, view, centers, bounds, fitBoundsOptions, spec, fly_to) {
  const select = document.createElement("select");
  select.className = "center-select";
  select.setAttribute("aria-label", spec.select_label);
  select.append(new Option("---", ""));
  for (const center of centers) {
    select.append(new Option(spec.option(center), center.slug));
  }
  select.value = view.slug;
  select.addEventListener("change", () => {
    view.slug = select.value;
    const center = centers.find(d => d.slug === view.slug);
    if (center) {
      fly_to(center);
    } else {
      map.fitBounds(bounds, {...fitBoundsOptions, duration: 3600});
    }
  });
  return select;
}

function make_details(center, spec) {
  const details = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = spec.title(center);
  details.append(title);

  for (const line of spec.lines(center)) {
    const row = document.createElement("div");
    row.textContent = line;
    details.append(row);
  }

  const note = spec.note?.(center);
  if (note) details.append(...render_note(note));
  return details;
}

// Renders the small Markdown subset the specs use: `---` rules and paragraphs.
function render_note(markdown) {
  const nodes = [];
  for (const block of markdown.split(/\n\s*\n/)) {
    const text = block.trim();
    if (!text) continue;
    if (/^-{3,}$/.test(text)) {
      nodes.push(document.createElement("hr"));
    } else {
      const paragraph = document.createElement("p");
      paragraph.textContent = text.replace(/\s*\n\s*/g, " ");
      nodes.push(paragraph);
    }
  }
  return nodes;
}
