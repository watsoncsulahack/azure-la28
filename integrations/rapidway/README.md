# RapidWay Coliseum integration

This integration applies to the RapidWay capstone source at `a4a041c5dc94cbb0b23d24d3a57857bc15028e1c`. It uses Coliseum Explorer 0.4.7 reference geometry derived from the Azure LA28 model at `4b15fc6`.

The app opens on the Coliseum ticket map. Try **123A, Row 24, Seat 8**. **Get directions** uses RapidWay's shared route planner to offer **East approach plaza** and **North approach**. The 3D view highlights the selected chair and can play a first-person walkthrough via the mapped aisle. The last approach to the chair is illustrative. Positions, seat numbering and accessibility remain unverified.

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

The Azure LA28 workflow on `build/rapidway-pilot` builds a debug APK with Flutter 3.50.3. It expects a temporary, authorized archive of the capstone snapshot as `RW_PILOT_SOURCE_0` through `RW_PILOT_SOURCE_6` (base64, 44,000-character chunks; the archive digest is pinned in the workflow). The public repository does not contain the capstone archive. CI uploads only a GPG-encrypted APK; the person provisioning the build supplies `RW_PILOT_APK_PASSPHRASE` and retains it for local decryption. Remove the temporary secrets after the build. Debug APKs are for sideloading and are not production-signed.
