# RapidWay Coliseum integration

This integration applies to the RapidWay capstone source at `a4a041c5dc94cbb0b23d24d3a57857bc15028e1c`. It uses Coliseum Explorer 0.4.7 reference geometry derived from the Azure LA28 model at `4b15fc6`.

RapidWay is an extendable venue wayfinding platform. The publicly documented Coliseum model is the IS699 / LA28 showcase, not a prerequisite for using RapidWay at another venue.

The integrated app keeps the original RapidWay shell: **Map**, **Search**, and **Navigate**, with **Studio** and the venue picker in the app bar. **LA Memorial Coliseum** is a venue inside that shell, not a separate app. On Map, the **2D / 3D** switch stays on the map, matching the classroom demo. Accessibility symbols from the 2024 venue chart appear on both views as area markers, not certified seats or step-free routes.

**Try Coliseum navigation → Start directions** loads a candidate route from **North approach** toward **123A, Row 24, Seat 8**. Open **2D directions** or **View remaining route in 3D** and confirm landmarks manually. Both views retain the same route and progress. On the 2D map, pinch to zoom and drag to pan; the full-screen map has no enclosing page scroll. In 3D overview, one finger orbits and two fingers pinch/drag to zoom/pan. **Play walkthrough** is a simulation, not live positioning.

The route compiler excludes turf and park grass; paths use modeled circulation surfaces, stairs, and the north aisle between seating blocks. There is no mapped spectator route from East approach to the north seating aisles. Walkthroughs stop at the last mapped aisle and never invent a path through seating or railings. All seats remain visible with non-destination sections dimmed. The selected section, row, and optional modeled seat have a floating label. Positions, seat numbering and accessibility remain unverified.

**Demo Mode** offers **Coliseum 3D Explorer** (model only, no ticket or route) and **Original RapidWay 3D & navigation** (COB-140A; try choosing seat F16 and an entrance). **Other RapidWay tools** still opens the reusable Map, Search, Navigate and Studio workflows.

## Apply and build

Use Node 22+ and a Flutter SDK matching RapidWay's lockfile. Run the following from this Azure LA28 checkout. In a shallow checkout, fetch the model branch first with `git fetch origin feature/coliseum-peristyle-seating`.

```sh
bash integrations/rapidway/apply.sh /path/to/rapidway
cd /path/to/rapidway
flutter pub get --enforce-lockfile
flutter build web --no-pub --no-web-resources-cdn
bash tool/serve_web.sh
```

Open `http://127.0.0.1:8767/`. The apply script reads only the pinned model inputs, applies both app patches, and generates and checks the viewer and route assets. Re-running it on the same patched checkout is supported. Use a clean RapidWay checkout at the pinned tag for a new installation.

## Reusable venue pilot

1. In the built RapidWay app, open **Other RapidWay tools → Studio → Import JSON file**. Select `tool/fixtures/rapidway-preview-hall.json` (also [in this repository](fixtures/rapidway-preview-hall.json)). The import stages a draft without saving or activating it.
2. Open **Review and Deploy**. The review shows **2 / 3** reachable destinations, **Seat A3** as disconnected, and **4** unverified connections. Choose **Deploy Venue → Navigate This Venue** to activate the package locally.
3. Open **Accessible Seating**, choose **Seat A2**, and use **Plan route** to select either entrance. Preview the route, then switch between **2D** and **3D**. Both views use the same destination, start, and route. The 3D mode projects the same graph coordinates, not a building model.
4. In **Plan route → Route preferences**, enable **Step-free route**. No route qualifies, even though A2 is marked and its candidate route has known grades: the links are unverified. Turn the preference off to try manual or simulated guidance.
5. Repeat the import with the generated `tool/fixtures/coliseum-east-approach-preview.json` to see the same workflow with **East approach plaza → Peristyle terrace**. This is one model-based segment, not the full stadium, and its grade is unknown.

The existing RapidWay `schemaVersion: 1` venue package has one optional opt-in field: `spatialPreviewFrame: "local-enu-metres-v1"`. The package's `floorId` covers all waypoints; coordinates are local X east, Y north, Z up in metres. `coordinateReference` records the origin and provenance. Graph IDs and references are validated on import; the visualization derives from those IDs and positions rather than storing an independent seat list. The extension is preserved by import/export and local persistence. Legacy packages without the field retain their previous behavior. Strict step-free mode in preview packages excludes unverified links and applies the existing stairs/grade rules. A dataset flag is not physical certification; live tracking is disabled for these packages.

Run the pilot tests and baseline suite in the patched RapidWay checkout:

```sh
flutter analyze --no-pub
flutter test --no-pub test/features/reusable_venue_pilot_test.dart
flutter test --no-pub
```

The pilot is single-floor and local only. It does not add arbitrary GLB import, surveyed alignment, verified stadium routes, or cloud publication.

## Android CI export

The Azure LA28 workflow on `build/rapidway-pilot` runs analysis and tests before building an Android arm64 debug APK with Flutter 3.50.3. It expects a temporary, authorized archive of the capstone snapshot as `RW_PILOT_SOURCE_0` through `RW_PILOT_SOURCE_6` (base64, 44,000-character chunks; the archive digest is pinned in the workflow). The public repository does not contain the capstone archive. CI uploads only a GPG-encrypted APK; the person provisioning the build supplies `RW_PILOT_APK_PASSPHRASE` and retains it for local decryption. Remove the temporary secrets after the build. Debug APKs are for sideloading and are not production-signed.
