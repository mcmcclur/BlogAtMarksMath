# My Data Centers

This guide applies to `posts/MyDataCenters/` and its children. Read the repository
`AGENTS.md` too. This is a full-width Quarto post on Mark McClure's personal blog.
Readers can locate the DigitalOcean facilities in the CSV, compare their details,
and inspect the sites in satellite imagery.

## Start here

1. Run `git status --short -uall` at the repository root. Preserve existing edits,
   including untracked post files. Work in this post unless the task needs a
   site-wide change.
2. Read `index.qmd`, the CSV header, and the relevant functions below. Paths in
   the tables are relative to this post. Run shell commands from the repo root.
3. Make the smallest change that meets the request. Keep prose easy to edit
   and put shared behavior in the JavaScript used by both providers.
4. Run the relevant checks below. Say which provider and interactions you
   actually tested and whether you saw live tiles.

## Where to edit

| File | Responsibility |
| --- | --- |
| `index.qmd` | Post metadata, prose, MapLibre CSS link, Lua filter registration, accessible map container and short Observable JS (OJS) cell |
| `MyDataCenters.csv` | Source for the bounds, markers, dropdown options and facility details |
| `components/make_map.js` | Provider loading, map construction, camera, markers, layers, controls and popup contents |
| `components/mapbox-token.lua` | Quarto render-time bridge from the environment to the map container |
| `styles.css` | Responsive map height, labels, popups and controls, scoped under `#map` |

The existing CSV lives beside `index.qmd`. Keep that path for ordinary edits.
If the data workflow grows, follow the repository convention of putting raw
inputs and Python transformations in `_process/` and new browser-ready datasets
in `data/`. Update `FileAttachment` if an input moves. There is no separate
JavaScript build or npm install for this post.

## Data contract

Use one row per facility. The first two columns are **lat, lon**. Both map
libraries take **[lon, lat]**. A reversed pair can look valid and still put a
marker on the wrong continent.

| Columns | Meaning and checks |
| --- | --- |
| `lat`, `lon` | Decimal degrees. Use negative longitudes for the current North American sites. |
| `slug` | Unique, nonempty text such as `NYC1`. Used for marker labels, dropdown values and lookup. The empty string means overview. |
| `city`, `host` | Facility locality and hosting company. Quote CSV values containing commas. |
| `square_feet`, `capacity_mw` | Numeric facility area and power capacity. Omit units and thousands separators. Fractional MW are valid. |
| `opening_year`, `digitalocean_launch_year` | Facility opening and DigitalOcean launch are separate events. Keep both fields. |

OJS parses the CSV with `.csv({typed: true})`. The code assumes at least one
row and complete values. In particular, a blank area can break
`square_feet.toLocaleString()`. If a value is unknown, handle it explicitly
in the UI before adding incomplete rows. Never invent a value. Check for a
line break before appending a row because the CSV may lack a final newline.

## How the map works

- Quarto passes the fenced Div with ID `map` to the Lua filter. The filter
  accepts only a public `pk.` token and sets `data-mapbox-token` when available.
  Keep the Div ID, Lua check, OJS call and CSS selectors in sync. A raw HTML
  replacement may bypass the filter.
- The OJS cell imports `make_map`, reads the CSV, and calls
  `make_map("map", centers, invalidation)`. Keep the cell's output hidden.
  The map draws directly into the existing Div. OJS can rerun the cell, so
  clean up timers, listeners and map instances on invalidation.
- `make_map` owns the active instance and shared `view` object. With a token,
  `load_mapbox` loads matching JS and CSS from Mapbox GL JS 3.37.0. The token
  goes into the map constructor. Without a token, the code imports MapLibre
  GL JS 6.23.1 directly. If changing MapLibre versions, update the JS import
  and the stylesheet in `index.qmd` together.
- Mapbox has a 15-second startup timeout. Loading failures, certain style or
  satellite errors, and HTTP 401, 403 or 429 can trigger the one-way fallback.
  It saves center and zoom, removes the previous map and rebuilds from
  `view.camera`, `view.satellite` and `view.slug`. Guard against late callbacks
  after fallback or disposal. The original OJS return value can refer to the
  old instance after a later failure. Bind controls to the current map inside
  `draw_map` instead of relying on that return value.
- `draw_map(gl, ...)` uses the selected provider's classes. Add sources and
  layers after the style loads. The map starts fitted to all CSV coordinates,
  with room for controls and labels. Two-finger trackpad scrolling zooms.
- `make_basemap_switch` toggles raster layer visibility over the street map.
  Mapbox uses Light v11 and Mapbox Satellite. MapLibre uses OpenFreeMap
  Positron and `add_libre_sources` for VersaTiles plus USGS aerial imagery.
  Preserve attribution. The USGS source uses **z/y/x** and covers a limited
  rectangle around the US sites starting at map zoom 12. Toronto uses the
  lower-resolution global mosaic. Check coverage when adding a distant site.

## Common changes

- **Add a facility** by editing the CSV. The marker, bounds and dropdown
  follow automatically in file order. Check for label overlap. `NYC1` has a
  special west-facing label and matching anchor to separate it from `NYC2`.
- **Change the popup** in `make_details`. Use DOM nodes and `textContent` for
  CSV values. Style both `.mapboxgl-*` and `.maplibregl-*` popup classes.
- **Change navigation** in `make_center_select`. The dropdown sits below the
  Map/Satellite switch. Its first option displays `---` and has value `""`.
  A facility flies to zoom 16 over 3,600 ms. Reset uses the same bounds and
  fit options as startup, even after a provider change, and takes the same
  3,600 ms. Keep the current
  basemap when navigating. Selecting a facility does not open its popup.
- **Add a control** to the shared controls container in `draw_map`. Keep
  keyboard access and accessible names. Store any state that must survive
  fallback in `view`. Check that new controls do not cover markers on phones.

## Preview and verify

Run these from the repository root, one at a time. Stop a running preview with
Ctrl-C before starting another. Use the local HTTP URL Quarto prints. Opening
the generated HTML directly with `file://` will not run OJS correctly.

```sh
node --check posts/MyDataCenters/components/make_map.js

# Mapbox through the development profile
quarto preview posts/MyDataCenters/index.qmd --profile devel

# MapLibre without a token, even if the shell normally exports one
MAPBOX_TOKEN='' quarto preview posts/MyDataCenters/index.qmd

# Check the production render without publishing
quarto render posts/MyDataCenters/index.qmd --profile production
```

The profiles use `_environment-devel` and `_environment-production` at the repo
root. A plain render may have no token. Restart preview or render again after
environment changes. Public tokens are visible in rendered HTML. Never print,
paste or hardcode token values, or expose a secret token. To check the active
provider, run this in the browser console after the map appears.

```js
document.querySelector("#map canvas")?.className
```

Expect `mapboxgl-canvas` or `maplibregl-canvas`. A token's presence alone
does not prove Mapbox loaded. If the map is blank, check the browser console,
the CSV and module requests, the height of `#map`, WebGL support and network
access to the selected provider. Redact tokens from any request URLs you share.

### Browser checklist

1. Check both providers. Each starts with one marker per row and `---`
   selected. All markers fit. NYC1 and NYC2 are individually clickable.
2. Open a popup. Check RIC1 against the CSV, including both years and the
   formatted area. Close it and test trackpad zoom and the zoom buttons.
3. Switch to Satellite, fly to a US site and TOR1, then select `---`.
   Verify the overview returns with Satellite still selected. Switch back
   to Map and confirm the camera position stays put.
4. For fallback changes, block the Mapbox GL script in browser developer
   tools and reload the development preview. Expect one working MapLibre
   instance. Remove the block afterward. Test a failure after selection
   when possible and check that the dropdown and basemap survive.
5. Check narrow and desktop layouts, keyboard navigation, and both blog
   color schemes. Look for duplicate controls after a preview refresh.

There is no committed automated test suite for this post. A successful Quarto
render checks packaging. Live imagery and browser interactions need separate
verification. If network access is unavailable, report that limitation.

Quarto writes to `_site/`. The site pre-render script
`components/assemble_posts.py` can also regenerate the repository's
`components/_post_list.md`. Check `git status --short -uall` again and keep
unrelated generated changes out of the handoff. Leave existing user work intact.
