# AGISTutor Learning Archive Plates — Attribution & Geodetic Notes

This directory contains the 96 language-neutral WebP base plates (24 EPSG scenes × 2 skins × 2 aspect ratios) used by the AGISTutor learning archive poster exporter.

## Cartographic & Visual Data Sources

| Asset Layer | Plates | Source | License / Attribution |
| :--- | :--- | :--- | :--- |
| Elevation DEM (Terrarium PNG) | 01, 02, 03, 04, 05, 07, 09, 11, 13, 15, 17, 19, 21 | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen / SRTM / ArcticDEM / GMTED / ETOPO1) | Public dataset; attribution required per AWS Terrain Tiles / Mapzen terms |
| City Basemap Tiles | 06, 08, 10, 12, 14, 16, 18, 20, 22, 24 | OpenStreetMap / CARTO basemap tiles (reprojected offline to target EPSG) | © OpenStreetMap contributors (ODbL) · © CARTO |
| Antarctic Physical Geography | 23 | [Natural Earth](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) 50m Land & Rivers | Public Domain |
| Brand Mark (`brand.svg`) | All 24 | AGISTutor first-party asset (`public/brand.svg`) | AGISTutor project asset |
| Typography | All 24 | IBM Plex Sans / IBM Plex Mono, Georgia / Palatino / STSong system fallbacks | IBM Plex: SIL Open Font License 1.1 |
| Landmark Engravings | 02, 04, 06, 08, 10, 18, 20, 22, 23, 24 | Offline design repo (`data/engravings/`) | **Pre-release check required**: verify and record original license/provenance before commercial or wide public redistribution |

## Geodetic & Projection Notes

1. **Projected Plan Insets**: Every square locator inset is inverse-sampled on the target EPSG native projected grid using `pyproj` / `PROJ` (EPSG DB v12.029). The main isometric relief or engraving illustration is artistic and not for direct measurement.
2. **US Survey Foot (`EPSG:2263`)**: Plate 10 (`NAD83 / New York Long Island (ftUS)`) displays and samples coordinates in US survey feet (`ftUS`).
3. **Polar Stereographic Axes (`EPSG:3413`)**: Plate 21 (`WGS 84 / NSIDC Sea Ice Polar Stereographic North`) uses its official planar grid axis prefixes `X` / `Y` rather than `E` / `N`.
4. **CGCS2000 Plates (`EPSG:4546`, `4548`, `4549`, `4539`)**: Because offline PROJ registries do not distribute a certified WGS84-to-CGCS2000 datum transformation, geographic coordinates for Guilin, Beijing, Shanghai, and Lhasa are projected directly on `EPSG:4490` (CGCS2000). The resulting epoch/datum offset (~0.7–1.0 m) is sub-pixel at poster scales (>5 m/px), and is documented for transparency; these plates are intended for educational cartography rather than surveying-grade positioning.
5. **Legacy Plate ID Migration**: Plate 07 (Aurlandsfjord, `7.06°E`) was corrected from `EPSG:25833` to `EPSG:25832` (UTM zone 32N). Stored preferences and `exportedPlates` records containing `07-epsg-25833-fjord` are automatically migrated to `07-epsg-25832-fjord`.
