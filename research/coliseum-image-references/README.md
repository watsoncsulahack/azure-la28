# Licensed Coliseum image references

This collection contains 32 licensed reference photographs of USC's home stadium, the Los Angeles Memorial Coliseum, for traceable future geometric refinement. Nineteen were captured in 2019–2026; thirteen earlier views are marked for historical comparison or corroboration of surviving details. No image-based geometry correction is claimed by this dataset release.

## Browse and use

- [Version 1 catalog](v1/catalog.csv) and [complete JSON metadata](v1/catalog.json)
- [Image credits](v1/ATTRIBUTIONS.txt) and [CC0 or attribution-only shortlist](v1/preferred-assets.csv)
- [Model integration plan](v1/model-integration-plan.csv) and [component map](v1/model-integration-map.json)
- [Dataset guide](v1/GUIDE.html), [offline gallery](v1/gallery.html), [contact sheet 1](v1/contact-sheet-1.jpg) and [contact sheet 2](v1/contact-sheet-2.jpg)
- [Included reference images](v1/images/), [source revision evidence](v1/source-evidence/) and [license terms](v1/licenses/)

Download or clone the repository and open `v1/gallery.html` in a browser for interactive filtering. GitHub's source viewer does not execute the gallery's JavaScript. Included reference copies are requested at up to 3840 pixels in width; portrait heights may be larger. Original URLs, file timestamps, source SHA-1 hashes and included-copy SHA-256 hashes are recorded. Large upstream originals can be fetched with the supplied script.

## Licensing

Five images are CC0, thirteen are CC BY, and fourteen are CC BY-SA. All selected photograph licenses permit commercial use under their terms. Each photograph retains its own license; this dataset does not acquire the Three.js MIT license or a future project-wide software license. Shared adaptations of ShareAlike photos carry additional obligations. Keep author credit, source links, license links, notices and modification disclosures with redistributed images. See the [repository rights notice](../../THIRD_PARTY_NOTICES.md).

New curator annotations, catalog structure and dataset scripts are CC0 1.0. Copied source-page text and evidence retain source terms. Photo licensing does not separately clear logos, artworks or identifiable people.

## Verification and reproducibility

```sh
python research/coliseum-image-references/v1/scripts/verify_dataset.py
python research/coliseum-image-references/v1/scripts/fetch_images.py
python research/coliseum-image-references/v1/scripts/fetch_images.py --originals
```

The verifier works offline with the Python standard library. It checks all 32 image/preview hashes, source revision records, CSV/JSON record counts, component references and file checksums. The downloader checks expected hashes and refuses silently changed remote bytes.

The canonical dataset is committed unpacked here. Duplicate hosting ZIP bundles are not copied into Git history. The existing private [hosted gallery](https://coliseum-model-explorer.csulb-4544.chatgpt.site/references/usc-coliseum-v1/index.html) remains a separate publication.

## Geometry interpretation

Images are uncalibrated. Modern seating blocks, peristyle openings, tower silhouette, exterior bays and circulation finishes are candidate refinements. The current jumbotron's pose and the estimated arch parameters need explicit photo-to-model alignment. Temporary NASCAR tracks, concert stages, crowds and event graphics are not permanent geometry. Seat-mount dimensions and full tower elevations remain evidence gaps.

[Methods and literature](../../analysis/coliseum-model/methods-and-literature.md) distinguishes implemented techniques, archived experiments and proposed image-based methods.
