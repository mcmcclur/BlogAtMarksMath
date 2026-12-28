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
| `index.qmd` | Post metadata, prose, MapLibre CSS link, Lua filter registration, two accessible map containers and one short Observable JS (OJS) cell |
| `data/MyDataCenters.csv` | DigitalOcean source for the bounds, markers, dropdown options and popup details of `#map` |
| `data/openai-us-data-centers.csv` | AI facility source for the same parts of `#ai-map` |
| `components/make_map.js` | Provider loading, map construction, camera, markers, layers, controls, popups and the per-dataset specs |
| `components/mapbox-token.lua` | Quarto render-time bridge from the environment to every `.dc-map` container |
| `styles.css` | Responsive map height, labels, popups and controls, scoped under `.dc-map` |

Both CSVs live in the post's own `data/` folder and are read with
`FileAttachment("./data/…")`, so both maps ship in one page. If a dataset needs
raw inputs or Python transformations, follow the repository convention:
`_process/` for raw inputs and transforms, `data/` for browser-ready output.
Update `FileAttachment` if an input moves. There is no separate JavaScript build
or npm install for this post.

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
| `opening_year`, `digitalocean_launch_year` | Facility opening and DigitalOcean launch are separate events. Keep both fields. The popup shows only the launch year. |

`openai-us-data-centers.csv` comes from the Epoch AI directory and keeps its
provenance columns. The map reads these:

| Columns | Meaning and checks |
| --- | --- |
| `slug` | Epoch's long identifier such as `openai-stargate-abilene`. Dropdown values and lookup only; too long for a marker label. |
| `name` | Popup title and dropdown text, paired with `city` in the dropdown. |
| `city`, `state`, `country` | `city` and `state` form the popup `Location:` line, joining the parts that exist. `country` is only used by the US filter, not shown. |
| `Company` | Operator, shown as `Company:` in the popup. `company_codes` in `make_map.js` shortens it to the marker tag (`MSFT`, `ORCL`, `CRWV`) and falls back to the full name, as `Softbank` does. |
| `Confidence` | `speculative`, `likely` or `confident`. Shown as `Confidence:` and it sets the dot fill through `confidence_colors`. An unknown value keeps the default orange dot. |
| `Capacity` | Power capacity in MW, shown as `Capacity: NNN MW`, and the value that sizes the dot. |
| `AI_Ready` | Year the site is AI ready, shown as `AI Ready: YYYY`, and it outlines the tag and dot in `#D98282` when the year is 2027 or later. |
| `status`, `capacity_basis`, `address`, `coordinate_basis`, `source`, `attribution` | Provenance kept for reference. `attribution` carries the CC BY 4.0 credit repeated in the post prose. Do not drop the credit. |

Column names here are mixed case (`Company`, `Confidence`, `Capacity`, `AI_Ready`),
so the spec reads them exactly; the DigitalOcean map's lowercase `capacity_mw`
stays separate. The `ai` spec's `filter` keeps rows whose `country` is
`United States`, so the bounds, markers and dropdown all follow. Change that
filter, not the CSV, if the scope ever widens; drop rows from the CSV only to
correct bad data. Every spec must define `filter`; return `true` for an
unfiltered map.

OJS parses the CSV with `.csv({typed: true})`. The code assumes at least one
row and complete values. In particular, a blank area can break
`square_feet.toLocaleString()`. If a value is unknown, handle it explicitly
in the UI before adding incomplete rows. Never invent a value. Check for a
line break before appending a row because the CSV may lack a final newline.

## How the map works

- Quarto passes each fenced Div having the class `dc-map` to the Lua filter. The
  filter accepts only a public `pk.` token and sets `data-mapbox-token` when
  available. Keep the Div ID and class, the Lua check, the OJS call and the CSS
  selectors in sync. A raw HTML replacement may bypass the filter.
- The OJS cell imports `make_map` and `make_ai_map`, reads both CSVs, and calls
  `make_map("map", centers, invalidation)` and
  `make_ai_map("ai-map", ai_centers, invalidation)`. Keep the cell's output
  hidden. Each map draws directly into its existing Div. OJS can rerun the
  cell, so clean up timers, listeners and map instances on invalidation.
- Both entry points call `build_map`, which owns one instance and one `view`
  object per map, and a per-dataset spec selects marker text, anchor, dropdown
  text and popup lines. With a token, `load_mapbox` loads matching JS and CSS
  from Mapbox GL JS 3.37.0 once for the page and the promise is cached, so two
  maps never insert the script twice. The token goes into each map constructor.
  Without a token, the code imports MapLibre GL JS 6.23.1 directly. If changing
  MapLibre versions, update the JS import and the stylesheet in `index.qmd`
  together. Both providers tolerate two maps in one page.
- Mapbox has a 15-second startup timeout per map. Loading failures, certain
  style or satellite errors, and HTTP 401, 403 or 429 can trigger the one-way
  fallback. It saves center and zoom, removes the previous map and rebuilds from
  `view.camera`, `view.satellite` and `view.slug`. Guard against late callbacks
  after fallback or disposal. The original OJS return value can refer to the
  old instance after a later failure. Bind controls to the current map inside
  `draw_map` instead of relying on that return value.
- `draw_map(gl, ...)` uses the selected provider's classes. Add sources and
  layers after the style loads. Each map starts fitted to its own CSV
  coordinates, with room for controls and labels. Two-finger trackpad scrolling
  zooms.
- `make_basemap_switch` toggles raster layer visibility over the street map.
  Mapbox uses Light v11 and Mapbox Satellite. MapLibre uses OpenFreeMap
  Positron and `add_libre_sources` for VersaTiles plus USGS aerial imagery.
  Preserve attribution. The USGS source uses **z/y/x** and covers a rectangle
  around the continental US starting at map zoom 12. Toronto, the UK, Norway
  and Indonesia fall back to the lower-resolution global mosaic. Check coverage
  when adding a distant site.

## Common changes

- **Add a facility** by editing the matching CSV. The marker, bounds and
  dropdown follow automatically in file order. Check for label overlap; the AI
  tags repeat per operator, so the dropdown and popup carry the identity.
  `NYC1` has a special west-facing label and matching anchor to separate it
  from `NYC2`, driven by the `anchor` entry of its spec.
- **Marker labels** are a button holding a `.center-dot` and a `.center-text`.
  The button *is* the marker element, so never set `position` or `transform` on
  `.center-label`: the provider positions it absolutely, and a `position:
  relative` drops every marker into document flow. `dot_size` sets `--dot` from
  the spec's `capacity` entry so dot area tracks capacity — diameter is the
  square root of the MW value, floored at 8px and capped at 36px so small sites
  stay clickable — and `--dot-fill` from `dot_color` colours the dot by
  confidence. `--stroke` from `stroke` replaces the white tag and dot borders;
  the AI spec returns `#D98282` for sites whose `AI_Ready` year is 2027 or
  later. `.center-text` offsets itself by half the dot so the tag clears
  it. A spec
  with `label_zoom` (the AI map uses 6) adds `labels-hidden` to the container
  below that zoom: the tags hide, the dots stay clickable, and the tags fade in
  once the map passes the threshold. Omit `label_zoom` to keep tags at every
  zoom, as the DigitalOcean map does. Clicking the dot flies to the facility and
  syncs the dropdown; clicking the tag opens its popup.
- **Change the popup** in the `title` and `lines` entries of the specs at the
  top of `make_map.js`. Use DOM nodes and `textContent` for CSV values. Style
  both `.mapboxgl-*` and `.maplibregl-*` popup classes. A spec's optional
  `note` returns extra Markdown for one site — NYC1 uses it — and
  `render_note` handles the subset: `---` becomes a rule and each blank-line
  separated block becomes a paragraph. Popups pass
  `maxWidth: "min(20rem, 78vw)"` to the provider constructor; that inline style
  is what overrides the 240px default, so a CSS `max-width` will not.
- **Change navigation** in `make_center_select`. The dropdown sits below the
  Map/Satellite switch. Its first option displays `---` and has value `""`.
  Its text comes from the spec's `option` entry. A facility flies to the spec's
  `detail_zoom` (16 for DigitalOcean, 14 for the AI map) over 3,600 ms; the
  shared `fly_to` also serves the dot click, and both keep the dropdown in
  sync. Reset uses the same bounds and fit options as startup, even after a
  provider change, and takes the same 3,600 ms. Keep the current basemap when
  navigating. Selecting a facility does not open its popup.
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
document.querySelector("#ai-map canvas")?.className
```

Expect `mapboxgl-canvas` or `maplibregl-canvas` for each. A token's presence
alone does not prove Mapbox loaded. If a map is blank, check the browser
console, the CSV and module requests, the height of the container, WebGL support
and network access to the selected provider. Two Mapbox maps need two WebGL
contexts; a browser that caps contexts can drop one. Redact tokens from any
request URLs you share.

### Browser checklist

1. Check both providers. Each map starts with one marker per row and `---`
   selected, and fits its own sites. The AI map shows bare dots until zoom 6,
   where its tags (`AWS`, `MSFT`, `GOOG`, `ORCL`, `CRWV`) fade in; the
   DigitalOcean tags show at every zoom and NYC1 and NYC2 are individually
   clickable.
2. Open a popup on each map. Check RIC1 against the CSV, including the launch
   year and the formatted area, and check an AI site for name, city and state,
   country, company and capacity. Close them and test trackpad zoom and the
   zoom buttons.
3. Switch to Satellite, fly to a US site and TOR1 on the first map and to a
   non-US site on the second, then select `---` on each. Verify each overview
   returns with Satellite still selected. Switch back to Map and confirm the
   camera position stays put. Confirm the controls of one map never move the
   other.
4. For fallback changes, block the Mapbox GL script in browser developer
   tools and reload the development preview. Expect two working MapLibre
   instances and no duplicate Mapbox script tags. Remove the block afterward.
   Test a failure after selection when possible and check that the dropdown and
   basemap survive on both maps.
5. Check narrow and desktop layouts, keyboard navigation, and both blog
   color schemes. Look for duplicate controls after a preview refresh.

There is no committed automated test suite for this post. A successful Quarto
render checks packaging. Live imagery and browser interactions need separate
verification. If network access is unavailable, report that limitation.

Quarto writes to `_site/`. The site pre-render script
`components/assemble_posts.py` can also regenerate the repository's
`components/_post_list.md`. Check `git status --short -uall` again and keep
unrelated generated changes out of the handoff. Leave existing user work intact.
