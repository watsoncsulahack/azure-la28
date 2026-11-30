# Coliseum model methods and literature

The current deliverable is viewer 0.4.1 plus a licensed architectural reference dataset. The methods combine documentary controls, parametric geometry, observed USGS surfaces, robust vertical fitting and explicit validation. The next image-guided stage will align photographs to model landmarks and fit selected geometric parameters. Paper relevance does not establish that an entire published algorithm has been implemented or that its reported accuracy transfers to this stadium.

## Techniques and implementation status

| Technique | Status in the committed project | Evidence |
| --- | --- | --- |
| Dimension-anchored parametric components | Implemented. Metre-based documentary controls and separately labeled estimates generate bowl bands, arch profiles, tower levels and repeated seat parts. | `apps/coliseum-mvp/dist/model.js`; `dist/data/venue.json`; source dimension catalog |
| Native airborne LiDAR surfaces | Implemented. Original LAZ hashes/frame are preserved; supported median-grid triangles retain holes and omit discontinuities. | `scripts/build-native-surfaces.py`; `dist/native-surface.js`; native validation |
| Robust regression | Implemented. Huber-style iteratively reweighted least squares fits the field plane and experimental cubic bowl profiles. | `scripts/build-hybrid.py::robust_fit`; `dist/data/hybrid-fit.json` |
| Curved primitive/envelope adaptation | Implemented as a bounded 0.4.0 experiment with 17 vertical profiles. Its bowl/seat deformation is disabled in the default 0.4.1 architecture. It is not Song et al.'s embedded-deformation implementation. | `analysis/coliseum-model/mvp-0.4.0/`; `dist/hybrid-model.js` |
| Hybrid representation and architectural regularity | Implemented. Uniform inferred concrete rows and rigid seat assemblies coexist with the fitted field plane and observed exterior terrain. | `dist/model.js`; `dist/hybrid-model.js`; `check-stadium-details.mjs` |
| Observation-versus-model diagnostics | Implemented. Withheld returns, angular holdouts/buffers and support coverage accompany vertical residual statistics. These are same-survey diagnostics, not independent physical acceptance. | `build-hybrid.py`; `compare-hybrid.mjs`; archived comparison reports |
| Licensed image curation and feature mapping | Implemented. 32 images retain capture dates, source revisions, credits, rights terms and component-specific limitations. | `research/coliseum-image-references/v1/` |
| SIFT matching, essential-matrix estimation, RANSAC, image triangulation, incremental SfM and bundle adjustment | Research basis supplied by the project owner; no reproducible implementation/output of these image-reconstruction stages is present in this committed release. The supplied SfM papers ground the next stage. | P1 and P2 below; image dataset is currently uncalibrated |
| Photograph-to-model camera recovery and geometric fitting | Proposed next experiment. No new photo-derived arch dimensions or screen pose corrections are claimed in 0.4.1. | Peristyle/display pilot below; P5 and P6 |
| Terrestrial-scan structural member extraction and finite element analysis | Related research basis; not implemented by this viewer. Airborne visible-envelope data do not expose all load-bearing members. | P4 below; existing CAD is not a validated FEM |

Paths in the first rows refer to the application directory unless a repository-root path is given. Orbit controls, GPU instancing, mesh export and triangle sampling are application/verification techniques; they do not establish photogrammetric reconstruction or physical accuracy.

## Four papers supplied by the project owner

**P1. Zeeshan, Zaki, Pasha and Khizar (2025). [3D Reconstruction via Incremental Structure From Motion](https://arxiv.org/abs/2508.01019).** [Supplied PDF](https://arxiv.org/pdf/2508.01019). The paper describes an incremental image-reconstruction workflow with feature matching, pose estimation, triangulation and bundle adjustment. It is an implementation reference for compatible image subsets, not evidence that our mixed-date dataset has already been reconstructed.

**P2. Schönberger and Frahm (2016). [Structure-from-Motion Revisited](https://openaccess.thecvf.com/content_cvpr_2016/html/Schonberger_Structure-From-Motion_Revisited_CVPR_2016_paper.html).** [Supplied PDF](https://openaccess.thecvf.com/content_cvpr_2016/papers/Schonberger_Structure-From-Motion_Revisited_CVPR_2016_paper.pdf). CVPR, 4104–4113. A primary reference for incremental SfM and the COLMAP pipeline. The project has not yet run COLMAP or produced registered photo cameras in this release.

**P3. Song, Xia, Wang and Chen (2020). [Curved Buildings Reconstruction from Airborne LiDAR Data by Matching and Deforming Geometric Primitives](https://arxiv.org/abs/2003.09934).** [Supplied PDF](https://arxiv.org/pdf/2003.09934). [Related publication DOI](https://doi.org/10.1109/TGRS.2020.2995732). This was already cited by the 0.4.0 project as a methodological influence for curved primitive refinement. Our cubic vertical profiles are a narrower project-specific method, not the paper's complete deformation/assembly algorithm.

**P4. Algadi et al. (2025). [Digital twin-oriented generation of structural data and models with LiDAR scan point clouds](https://doi.org/10.1186/s43065-025-00140-4).** Journal of Infrastructure Preservation and Resilience, 6, article 32. This stadium study compares plan-, measurement- and terrestrial-LiDAR-derived structural models, including static analysis. It supports independent geometric validation and model updating. Its scan acquisition, member modeling and FEM workflow have not been reproduced for the Coliseum; its underlying data are described as proprietary.

## Additional references already discussed

**P5. Debevec, Taylor and Malik (1996). [Modeling and Rendering Architecture from Photographs: A Hybrid Geometry- and Image-Based Approach](https://www2.eecs.berkeley.edu/Pubs/TechRpts/1996/5357.html).** Architectural constraints and image observations jointly support a basic parametric model. This is the closest conceptual reference for a small peristyle/display refinement experiment.

**P6. Criminisi, Reid and Zisserman (2000). [Single View Metrology](https://www.robots.ox.ac.uk/~vgg/publications/2000/Criminisi00a/).** IJCV 40(2), 123–148. Supports geometric measurement and uncertainty reasoning from perspective views under stated geometric conditions. Uncorrected image pixel ratios are not general real-world length ratios.

**P7. Lepetit, Moreno-Noguer and Fua (2009). [EPnP: An Accurate O(n) Solution to the PnP Problem](https://doi.org/10.1007/s11263-008-0152-6).** IJCV 81, 155–166. Camera pose from calibrated-camera 2D/3D correspondences. Unknown focal length, lens distortion and crop require separate treatment; estimated model points are not surveyed controls.

**P8. Bosché et al. (2015). [The value of integrating Scan-to-BIM and Scan-vs-BIM techniques for construction monitoring using laser scanning and BIM: The case of cylindrical MEP components](https://doi.org/10.1016/j.autcon.2014.05.014).** Already cited by the 0.4.0 project. It motivates comparing an existing component model with observations and reconstructing discrepancies; our height-based stadium comparison does not reproduce its full MEP recognition workflow.

**P9. Lafarge and Mallet (2012). [Creating Large-Scale City Models from 3D-Point Clouds: A Robust Approach with Hybrid Representation](https://doi.org/10.1007/s11263-012-0517-8).** IJCV 99(1), 69–85. Already cited by the 0.4.0 project for combining primitives with mesh patches. Our hybrid representation does not implement the paper's complete classification and optimization pipeline.

**P10. Huber (1964). [Robust Estimation of a Location Parameter](https://doi.org/10.1214/aoms/1177703732).** Annals of Mathematical Statistics 35(1), 73–101. Foundational robust-estimation citation for the Huber-style reweighting used in the fitting code; added to the literature inventory after the fitting implementation.

**P11. Golparvar-Fard, Peña-Mora and Savarese (2009). [Application of D4AR](https://www.itcon.org/paper/2009/13).** ITcon 14, 129–153. Relevant to registering photographs and reconstructed observations against an existing model to inspect discrepancies. This is a next-stage comparison reference.

Machine-readable citations: [references.bib](references.bib). Recorded roles and implementation status: [methods-status.json](methods-status.json). These are citations and brief project-specific interpretations; no new paper PDFs or figures are redistributed.

## First image-guided geometry experiment

1. Select dated, configuration-consistent, preferably non-panoramic images from the curated dataset. Identify permanent architecture and distinguish temporary screens, stages and track installations.
2. Inventory each permanent display before relocating the single modeled west display. Its face dimensions have documentary support; its current pose is hard-coded. Additional missing displays may be part of the discrepancy.
3. Establish reliable model/image correspondences and estimate camera intrinsics, distortion and pose as appropriate. Register against source-backed controls, keeping estimated dimensions separate.
4. Fit a small parameter set: display location/orientation; arch opening widths/heights; pier width; wall curvature/depth. The current generator assumes equal smaller bays and semicircular arch crowns. The modeled 105 m peristyle span is an estimate and must not be used as independent ground truth.
5. Rectify approximately planar façade patches where valid. Use multiple views for curved façades, arch depth and setbacks. Preserve symmetry/repetition as explicit priors rather than forcing every noisy observation into geometry.
6. Validate against images withheld from fitting and independent dimensional controls when available. Report reprojection disagreement, uncertainty, observed support and unresolved features. A low pixel residual alone does not establish metre accuracy.

Feature references and evidence gaps are listed in the [dataset integration map](../../research/coliseum-image-references/v1/model-integration-map.json). No camera registration, jumbotron repositioning or new image-derived arch measurements are claimed by this publication checkpoint.
