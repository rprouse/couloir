# Couloir - Product Specification

## Vision

Couloir is a personal backcountry ski route library. It is a map-centric web application for a single expert user to build and maintain a private, structured collection of backcountry ski routes, recorded tracks, terrain waypoints, and geolocated recon photographs.

The core workflow it supports: scout terrain from across the valley with binoculars and a camera, tag photos to exact map locations, overlay planned routes and recorded tracks on 3D terrain, and annotate key features with waypoints. Over time Couloir becomes an intimate, personal atlas of known terrain.

The application is self-hosted: one small server (a Docker container on a home server) holds the library and serves the app, so it can be used from any computer or phone without the data living in one browser. Using it needs an account, made on the server, so it can be reached from the internet as well as the home network or tailnet. Each account will get its own private library (Phase 24); the architecture also leaves room for offline field use without requiring a rewrite.

---

## User

A single expert backcountry skier based in Fernie, BC. Comfortable with technical tools. Uses the app for pre-trip planning, post-trip logging, and long-term terrain knowledge accumulation. Accesses the app on desktop in the planning phase and potentially on mobile in the field.

---

## Core Concepts

### Route
A planned line through terrain, imported from a GPX route file. Represents intention - where you plan to ski. May be created in an external tool (Gaia GPS, CalTopo, Garmin) and imported. Has a name, description, color, ATES (Avalanche Terrain Exposure Scale) rating, technical difficulty rating, and tags. ATES and technical difficulty are independent and both optional.

### Track
A recorded GPS track, imported from a GPX track file. Represents reality - where you actually skied. Captures the ground truth of a descent or tour. Has a name, date, description, color, and tags. Elevation profile is derived from the GPX data. Stores both total elapsed time and moving time (time spent above a movement-speed threshold), so a tour with rest stops can be understood as effort versus wall clock.

### Waypoint
A named point feature pinned to a map location. Used to mark terrain features: entry gates, cliff bands, rollover points, hazard zones, skin track junctions, cache locations, summit points, etc. Has a name, description, category, icon, elevation, and tags.

### Photo
A geolocated photograph for recon photography: photos taken from across the valley looking at potential ski lines, used for navigation and route assessment. A photo is pinned to the map **where it was taken**: from EXIF GPS when present, otherwise placed by the user. It can be repositioned while being created or edited. Has name, description, bearing (the compass direction the camera faced, prefilled from EXIF `GPSImgDirection` when present), elevation, capture date, and tags. Photos relate to nearby routes, tracks, and waypoints by spatial proximity on the map; there are no explicit links.

---

## Feature Set

### Map

- MapLibre GL JS as the map renderer
- Maptiler as the tile and terrain provider (API key stored in settings)
- 3D terrain with adjustable exaggeration
- Slope angle overlay: avalanche angle bands (12–24°, 25–29°, 30–34°, 35–39°, 40–44°, 45°+) computed in the browser from the Maptiler terrain tiles, with a legend
- Aspect overlay: eight compass-direction colours on slopes of 12° and steeper, with a compass-rose legend. One overlay (slope or aspect) shows at a time; opacity is set in Settings
- Weather stations: Avalanche Canada's observation stations, drawn as avalanche.ca draws them: nothing when zoomed out to a whole province (below zoom 8), small grey circles with a black border over a region, and from zoom 10 grey round-ended pills with a black border, labelled in black with the last 24 hours of snowfall (the default) or the current air temperature, whichever Settings picks, with the unit (`18 cm`, `-6°C`) so the two can't be confused. Clicking one opens a panel like Avalanche Canada's station page: the station's elevation and who runs it, its latest readings, charts of snow height, temperature and wind, and an hourly table, with Avalanche Canada's credit and a link to its page. Settings can turn them off.
- Freezing level overlay: terrain above the modelled freezing level (below 0 °C) in blue and below it in orange, split at the freezing level for the map centre from Environment Canada's GEM model via Open-Meteo (free, no key). Refetched as the map moves; a slider steps through the next 72 hours. One of the terrain overlays, so it replaces slope or aspect
- ATES terrain ratings: Avalanche Canada's per-area ATES zones (Simple, Challenging, Complex, …), imported from the KMZ files its Trip Planner offers. Coverage is only the areas the user has imported. A separate switch, so ATES can sit on top of slope or aspect, with a class legend and the caveat that ATES rates terrain exposure, not current avalanche danger. Clicking a zone shows its class and definition with the terrain readout. Credited to Avalanche Canada on the map
- Terrain at a point: click empty map (long-press with a finger, so an ordinary tap doesn't open it) to read the ground elevation, slope angle (in its slope-band colour) and aspect there, plus the coordinates with a copy button. Read from the elevation grid, so it works with 3D terrain off. The popup notes the grid's resolution (about 25 m), since short steep rolls read gentler than they are. Not while placing a waypoint or photo or drawing a route
- Basemap switcher: Satellite, Satellite Hybrid (labelled), Outdoor/Topo, Winter
- Compass and zoom controls
- Current location indicator (when available)
- Pitch and bearing reset controls

### Layer System

All four data types are rendered as distinct map layers. Each layer can be toggled on or off independently. Layers can be filtered by tag. The layer panel shows item counts per layer.

### Folders

- Routes, tracks, waypoints and photos can be filed in named folders, usually one per area. One level (no nesting); each item is in at most one folder, or Unfiled.
- Every folder and every item has its own map switch. An item shows on the map only when its layer, its folder and its own switch are all on and it passes the tag filter. Turning a folder off and on again keeps the items that were switched off one by one.
- **Show all** and **Hide all** inside a folder switch every item in it on or off (all four types). Show all also turns the folder on; Hide all leaves the folder on, so you can switch everything off and then pick a few. They appear in the folder's menu, and inside the folder whenever some of its items are hidden.
- The Layers tab lists folders in alphabetical order, then Unfiled, with shown-of-total counts. Each folder's menu: Rename, Zoom to folder, Show only this folder, Show all items, Hide all items, Delete. Deleting a folder moves its items to Unfiled.
- Move an item to another folder (or Unfiled) by dragging it onto the folder in the Layers tab, with the Move button on its row (other folders, Unfiled, or a new folder; this is the way on a phone), or with the Folder picker in its detail panel, which saves straight away without Edit.
- New items (GPX imports, waypoints, photos) go into the "New items go to" folder chosen in the Layers tab's **Add to library** menu (remembered per browser). Every detail panel shows the folder and can change it, including creating a new folder inline.
- Folder and item switches are stored in the library, so every device shows the same map. Folders are included in the ZIP backup.

- Routes - rendered as colored polylines with direction indicators
- Tracks - rendered as colored polylines, visually distinct from routes
- Waypoints - rendered as categorized icons/markers
- Photos - rendered as small blue dots on the map, with a direction arrow when zoomed in

### Routes

- Import GPX route files (single or batch). Re-importing a file the user has already imported is detected by content hash and prompts: replace, skip, or import as a new copy.
- Draw a new route on the map (Create Route in the sidebar). Click or tap to add points at the end of the line, drag a point to move it, drag or click the small handle halfway along a stretch to insert a point, select a point and press Delete (or Remove point) to remove it, Reverse the direction, Undo and Redo (also Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y). Between the placed points the line is filled in every 20 m with elevations from the terrain, so the profile, gain/loss and time estimate follow the ground; the panel shows distance, gain, loss, a skiing Munter estimate and the profile as you draw. A new route is then named and filed (folder, tags, colour, ATES, technical difficulty). Its source reads "Drawn in Couloir".
- Edit line reshapes any route, including GPX imports. An imported route gets handles on a simplified set of its points; its original points are kept except next to a point that is moved, inserted or removed. Saving keeps the route's other fields, and re-importing the original GPX still offers Replace, which restores the file's line.
- Cancel or Esc asks before throwing away changes (Esc first deselects a selected point).
- Parse and store route geometry and metadata
- Display on map as styled polyline
- Each route has a kind: Access (the approach), Run (a descent), Tour (a line that goes up and down) or Other (the default, and every route from before kinds). Choosing a kind gives the route that kind's colour (Access teal, Run pink, Tour violet, Other sky blue), which can still be changed. Runs are drawn solid and a little wider; the other kinds are dashed. From zoom 13 a run's name follows its line.
- From zoom 13, arrows along every route and track, in the line's colour, show which way it goes. Reverse direction in a route's panel flips the line (gain and loss swap); pressing it again flips it back. Tracks keep the direction they were recorded in.
- Click route on map to open detail panel
- Detail panel: name, description, kind, distance, elevation gain/loss, ATES rating, technical difficulty, tags
- Elevation profile chart in detail panel, shaded by the slope of the terrain under the line (the slope overlay's bands), with the angle on hover and a summary such as "1.2 km at 30°+ · max 38°". "Colour line by slope on the map" draws the open line in the same colours, and keeps it coloured after the panel is closed (the panel covers most of a phone screen) until another route or track is opened.
- Aspect and elevation summary in the detail panel: a rose of eight aspects by three elevation bands (alpine in the centre, treeline, below treeline), each cell shaded by its share of the line's terrain at 12°+, with a line such as "1.2 km on slopes 12°+ · 40% NE · 25% N · 1,820–2,310 m". Read it against the aspect/elevation rose in an avalanche bulletin. The treeline elevations are a setting (default 1,900–2,300 m).
- Edit metadata (name, description, kind, color, tags, ATES, technical difficulty)
- Delete route
- Conditions (a collapsible section in the detail panel, fetched only while open): pick a day, today to six days out.
  - Avalanche forecast for the route's trailhead from Avalanche Canada's API (Parks Canada bulletins included): region, issue time, danger by elevation band for the day, avalanche problems (elevations, aspects, likelihood, size), highlights, travel advice and confidence, credited to the issuer with a link to the full bulletin. Says so when no region covers the route, when the bulletin has no rating for the day, or when the forecast can't be fetched. It is part of the route's conditions, not a forecast browser.
  - Weather at the trailhead and the high point (each at its own height) from GEM, ECMWF and GFS via Open-Meteo: a summary from the per-hour median of the models (temperature range, strongest gust, new snow, precipitation, freezing level range), new snow by model, and an hourly chart with one line per model plus the blend for temperature, wind, precipitation or freezing level.

### Tracks

- Import GPX track files (single or batch). Re-importing is detected by content hash, with the same replace/skip/new-copy prompt as routes.
- Parse and store track geometry, timestamps, and metadata
- Display on map as styled polyline (visually distinct from routes)
- Click track on map to open detail panel
- Detail panel: name, description, date recorded, distance, total elapsed time, moving time, elevation gain/loss, tags
- Elevation profile chart in detail panel, shaded by terrain slope as for routes
- Aspect and elevation summary, as for routes
- Edit metadata
- Delete track

### Waypoints

- Create by clicking on the map
- Category picker: Entry Gate, Cliff Band, Rollover, Hazard, Skin Track, Cache, Summit, Point of Interest, Other
- Each category has a distinct icon and default color
- Optional per-waypoint icon (parking, skier, camp, cabin, … from a curated set of Material Symbols) and colour (preset swatches or a custom hex), each falling back to the category's
- Name, description, elevation (auto-filled from terrain if available), tags
- Click waypoint on map to open detail panel
- Edit all fields
- Delete waypoint
- Drag to reposition

### Photos

- Upload photo file. JPEG and PNG are supported; HEIC is rejected with a guidance message (on iPhone: Settings → Camera → Formats → Most Compatible).
- EXIF data is read at import for orientation, GPS coordinates, camera direction (`GPSImgDirection`), altitude, and capture date. Orientation is applied to the stored JPEG; remaining EXIF is stripped from storage.
- Placement: if the photo has EXIF GPS, the map flies there and the pin is dropped at that position. Without EXIF GPS, the photo's thumbnail follows the cursor and the user clicks the map where the photo was taken.
- The pin is draggable while the photo is being created or edited; coordinates can also be typed in edit mode. In view mode the position is locked.
- Add name, description, bearing (0-359°, direction camera was pointing — prefilled from EXIF when available), tags. The capture date is also prefilled from EXIF.
- Shown as a small blue dot at the photo's location (no clustering). From zoom 14, a photo with a bearing also shows a small arrow pointing the way the camera faced.
- Click photo dot to open photo viewer with full image and metadata.
- Edit metadata and reposition the pin (drag it in edit mode, or type coordinates).
- Delete photo and blob.

### Tools

The sidebar's Tools tab lists the calculators: Time estimate and Temperature by elevation. Each opens in a panel on the right of the map, one at a time.

### Time Calculator

- Munter-method travel time: (distance in km + elevation change in m / 100) ÷ rate, with fixed rates for Hiking (4 up, 6 down), Skiing (4, 10) and Bushwhacking (2, 2). Metric only.
- A panel on the right of the map, opened three ways: from Tools in the sidebar (type in uphill and downhill legs), from any route or track (Estimate time), or by loading a GPX file in the calculator, which can then be added to the library.
- Routes and tracks are split into uphill and downhill legs at their high and low points, ignoring climbs and drops smaller than a threshold set in Settings (default 30 m). Each leg's travel mode and grade can be changed.
- Breaks and a start time give a total and an estimated finish.
- For a track with timestamps: calculated against actual moving time and elapsed time.
- An elevation profile with climbs and descents in different colours. Hovering a leg or the profile highlights that leg on the map.
- Manual legs, breaks, start time and the threshold are remembered in the browser; nothing is saved to the library.

### Temperature by Elevation

- The user enters a temperature (°C) and the altitude it was read at (m). The panel lists the temperature every 100 m, aligned on that altitude, from 1000 m below it to 2000 m above (rows below sea level are left out), with a graph of elevation against temperature and the freezing level.
- A constant lapse rate, chosen from standard atmosphere (6.5 °C/km, default), dry clear air (9.8 °C/km) and moist air in cloud (5 °C/km). The panel notes that inversions break this.
- **Forecast at map centre** fills in the reading from the multi-model forecast (median of GEM, ECMWF and GFS, via Open-Meteo) for the current hour at the map centre, at the terrain height there. With a route or track open behind the calculator, **Forecast at route start** does the same for its start. The forecast's own freezing level shows beside the calculated one, with the Open-Meteo credit; typing a reading drops the forecast.
- The treeline band from Settings is shaded on the graph, with the temperatures at its top and bottom. With a route or track open behind the calculator, its elevation range is shaded too, its rows are marked in the table and the temperatures at its low and high points are listed.
- The inputs are remembered in the browser; nothing is saved to the library.

### Snowpack Journal

- One journal of dated notes on the snowpack in the user's home area, kept through the season. Notes have no location, folder, tags or map layer.
- A note is a date (default today) and free text, plus optional fields: new snow (cm), low and high temperature (°C), wind speed (calm / light / moderate / strong) and direction, avalanche problems, and red flags (whumpfing, shooting cracks, recent avalanches). Snow depth, sky, layers of concern, observed avalanches and confidence go in the text.
- Avalanche problems use Avalanche Canada's eight types. Each has the aspects and elevation bands where it was seen, picked on an aspect rose like the forecast's. A note has at most one problem of each type. No likelihood or size.
- **Add note** opens a quick dialog (centred on desktop, full screen on a phone). Several notes may share a day. Editing a note opens the same dialog; deleting asks first.
- A season runs from Aug 1 to Jul 31 and is named by its years (2026–27). It splits into fall, winter and spring, by default at Dec 15 and Mar 21. Either date can be moved for a season, since spring starts with the first real melt-freeze, not on a fixed day.
- The **season view** (the sidebar's **Snow** button) covers the whole screen. It shows one season at a time, with buttons to move to earlier and later seasons:
  - Summary tiles: notes, total new snow, biggest day, red-flag days, coldest low.
  - A daily new-snow chart and a temperature chart (the day's low-to-high range) on one date axis, with the phases shaded, and a strip below showing when each avalanche problem was present, plus red-flag days. Hovering shows a day's summary; clicking a day opens its notes.
  - Every note in date order under Fall, Winter and Spring, as one-line summaries that expand to the full text and an aspect rose per problem.
- Notes hold only what the user typed. Nothing from Avalanche Canada or Open-Meteo is copied in.
- Notes and changed season dates are part of the ZIP backup.

### Settings

- Maptiler API key input and persistence (localStorage), falling back to a key configured on the server (`MAPTILER_KEY`) so new computers need no setup. Invalid or revoked keys are surfaced explicitly: a non-2xx style fetch on startup opens the Settings panel with the key field focused, and runtime tile errors above a threshold show a non-modal banner.
- Map defaults: starting center coordinates, zoom level, default basemap
- Default terrain exaggeration value
- Export all data as a single ZIP bundle: metadata, photo blobs, and a manifest. The pre-export size is shown before download.
- Import data from a ZIP bundle. Import is additive — existing entities are updated when the bundle's `updated_at` is newer; new entities are inserted.
- Tag management: create, rename, and delete tags. Deleting a tag automatically removes its references from every entity.
- Weather stations: show them on the map or not, and label them with 24-hour snowfall (the default) or air temperature.
- ATES areas: import Avalanche Canada KMZ files (or drop them on the map), list them with zone counts, zoom to or delete each, and set the zone opacity. Re-importing an area replaces it. ATES areas are included in the ZIP backup.

### Search and Filter

- Global search across names and descriptions of all entity types. Results show their folder; opening a result that is switched off (or whose folder is off) puts it back on the map
- Filter any layer by one or more tags
- Tags are user-defined, color-coded, and shared across entity types

---

## Non-Goals for MVP

The following are explicitly out of scope for the MVP but should not be architecturally prevented:

- Sharing between users (each will have a private library from Phase 24, but nothing is shared except ATES areas)
- Collaborative editing
- Real-time GPS tracking in the app
- Turn-by-turn navigation
- Social features

---

## Design Principles

- Map is always the primary surface. Panels and UI chrome are secondary and collapsible.
- Dark theme by default. Backcountry planning happens in dim environments; light bleed from a white UI is unwelcome.
- Fast. Data loads from the home server over the local network; there should be no perceptible lag when switching layers or opening panels.
- Mobile-aware from the start. Layout adapts to narrow screens.
- No unnecessary UI. Every element earns its place.

---

## Future Considerations

- ~~Multi-user~~: sign-in is Phase 23, per-user route libraries Phase 24 (every row already carries `user_id`). Optional sharing between users stays a later idea
- Offline use in the field: cache library data and map tiles for areas without signal
- Direction arrow / bearing cone on photo pins (from the stored `bearing`)
- PWA install over HTTPS (Tailscale or a reverse proxy; see `docs/DEPLOY.md`)
- Capacitor wrapper for native iOS/Android
