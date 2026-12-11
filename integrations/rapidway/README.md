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

Open `http://127.0.0.1:8767/`. The apply script recreates the model inputs in a temporary directory and generates the viewer and route assets in the RapidWay checkout. It uses the app patch, the reference geometry patch and the row exporter in this directory.
