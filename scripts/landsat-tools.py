#!/usr/bin/env python3
"""Landsat teaching-data helper for the AGISTutor remote-sensing lesson.

Purpose
-------
Two jobs, both reproducible and both optional:

  fetch  Download Landsat 7 ETM+ bands for one scene from the public
         gcp-public-data-landsat bucket (anonymous HTTPS, no account, no key),
         verify every file against the bucket's MD5 ETag, and keep the raw
         files outside the repository.

  build  From downloaded bands, cut a small window around the campus and write
         (a) a multi-band GeoTIFF whose band order matches the lesson
         (1=blue, 2=green, 3=red, 4=near infrared) so a learner can switch
         RustGIS "Band Combination", and (b) the true-colour 3/2/1 and
         standard false-colour 4/3/2 PNG previews used on the course page.

The build command uses NumPy, Pillow and tifffile. If the lesson later stops using
Landsat data, delete this file together with public/data/landsat/ and the raw
folder; nothing else depends on it.

Usage
-----
    python scripts/landsat-tools.py fetch --out D:/data/landsat-raw
    python scripts/landsat-tools.py build --raw D:/data/landsat-raw

Defaults match the scene currently used by the course. Options --scene,
--centre-lat, --centre-lon and --size-km let you switch to another view.

Licence: USGS Landsat data has no restrictions on use or redistribution; cite
the USGS as the source. Record that citation wherever the images are shown.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
import urllib.request
from pathlib import Path

try:
    import numpy as np
    from PIL import Image
except ImportError:  # pragma: no cover - guidance only
    sys.exit("需要 Pillow 与 numpy；请使用项目提供的 Python 运行时。")

Image.MAX_IMAGE_PIXELS = None

BUCKET = "https://storage.googleapis.com/gcp-public-data-landsat"

DEFAULT_SCENE = "LE07_L1GT_044033_20040501_20160927_01_T2"
DEFAULT_CENTRE = (38.5382, -121.7520)
DEFAULT_SIZE_KM = 12.0

# WGS84 / UTM zone 10N constants (the scene's projection).
UTM_ZONE = 10
UTM_K0 = 0.9996
WGS84_A = 6378137.0
WGS84_F = 1 / 298.257223563


# --------------------------------------------------------------------------- #
# fetch
# --------------------------------------------------------------------------- #

def scene_prefix(scene: str) -> str:
    """LE07_L1GT_044033_20040501_... -> LE07/01/044/033/<scene>/"""
    match = re.match(r"(LE\d\d)_(L\d[A-Z]{2})_(\d{3})(\d{3})_", scene)
    if not match:
        raise SystemExit(f"无法解析场景名：{scene}")
    satellite, level, path, row = match.groups()
    collection = "01"  # Collection 1; Collection 2 lives under /02/ when available.
    return f"{satellite}/{collection}/{path}/{row}/{scene}/"


def list_objects(prefix: str) -> list[dict]:
    url = f"{BUCKET}?prefix={prefix}&max-keys=1000"
    with urllib.request.urlopen(url, timeout=60) as response:
        xml = response.read().decode("utf-8")
    objects = []
    for block in re.findall(r"<Contents>(.*?)</Contents>", xml, re.S):
        key = re.search(r"<Key>([^<]+)</Key>", block).group(1)
        size = int(re.search(r"<Size>(\d+)</Size>", block).group(1))
        etag = re.search(r"<ETag>([^<]+)</ETag>", block).group(1).strip('"')
        objects.append({"key": key, "size": size, "etag": etag})
    return objects


def md5_of(path: Path) -> str:
    digest = hashlib.md5()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def command_fetch(args: argparse.Namespace) -> int:
    prefix = scene_prefix(args.scene)
    out_dir = Path(args.out) / args.scene
    out_dir.mkdir(parents=True, exist_ok=True)
    wanted = {band.strip().upper() for band in args.bands.split(",") if band.strip()}
    objects = [
        item for item in list_objects(prefix)
        if re.search(rf"_({'|'.join(sorted(wanted))})\.TIF$", item["key"]) or item["key"].endswith("_MTL.txt")
    ]
    if not objects:
        print("该场景没有匹配的波段文件，请检查 --scene 与 --bands。", file=sys.stderr)
        return 1

    failures = 0
    for item in objects:
        name = item["key"].split("/")[-1]
        target = out_dir / name
        if target.exists() and target.stat().st_size == item["size"] and md5_of(target) == item["etag"]:
            print(f"跳过（已校验）：{name}")
            continue
        url = f"{BUCKET}/{item['key']}"
        print(f"下载 {name} …")
        try:
            with urllib.request.urlopen(url, timeout=300) as response, target.open("wb") as handle:
                while True:
                    chunk = response.read(1 << 20)
                    if not chunk:
                        break
                    handle.write(chunk)
        except OSError as error:
            print(f"  失败：{error}", file=sys.stderr)
            failures += 1
            continue
        if target.stat().st_size != item["size"] or md5_of(target) != item["etag"]:
            print(f"  校验失败：{name}", file=sys.stderr)
            failures += 1
            continue
        print(f"  完成，MD5 与桶内 ETag 一致（{item['size'] / 1e6:.1f} MB）")

    print(f"\n目标目录：{out_dir}")
    return 1 if failures else 0


# --------------------------------------------------------------------------- #
# build
# --------------------------------------------------------------------------- #

def latlon_to_utm(lat_deg: float, lon_deg: float) -> tuple[float, float]:
    """Forward transverse Mercator on WGS84; accurate to about a metre."""
    a, f = WGS84_A, WGS84_F
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    lon0 = math.radians((UTM_ZONE - 1) * 6 - 180 + 3)
    lat, lon = math.radians(lat_deg), math.radians(lon_deg)
    n = a / math.sqrt(1 - e2 * math.sin(lat) ** 2)
    t = math.tan(lat) ** 2
    c = ep2 * math.cos(lat) ** 2
    big_a = (lon - lon0) * math.cos(lat)
    m = a * (
        (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * lat
        - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * lat)
        + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * lat)
        - (35 * e2**3 / 3072) * math.sin(6 * lat)
    )
    x = UTM_K0 * n * (
        big_a + (1 - t + c) * big_a**3 / 6
        + (5 - 18 * t + t**2 + 72 * c - 58 * ep2) * big_a**5 / 120
    ) + 500000.0
    y = UTM_K0 * (
        m + n * math.tan(lat) * (
            big_a**2 / 2
            + (5 - t + 9 * c + 4 * c**2) * big_a**4 / 24
            + (61 - 58 * t + t**2 + 600 * c - 330 * ep2) * big_a**6 / 720
        )
    )
    return x, y


def read_mtl(scene_dir: Path, scene: str) -> dict:
    path = scene_dir / f"{scene}_MTL.txt"
    text = path.read_text(encoding="utf-8", errors="replace")
    fields: dict[str, str] = {}
    for key in (
        "DATE_ACQUIRED", "SCENE_CENTER_TIME", "CLOUD_COVER", "SUN_ELEVATION", "SUN_AZIMUTH",
        "DATA_TYPE", "COLLECTION_NUMBER", "COLLECTION_CATEGORY", "WRS_PATH", "WRS_ROW",
        "CORNER_UL_PROJECTION_X_PRODUCT", "CORNER_UL_PROJECTION_Y_PRODUCT",
        "REFLECTIVE_LINES", "REFLECTIVE_SAMPLES", "GRID_CELL_SIZE_REFLECTIVE",
        "SATURATION_BAND_1", "SATURATION_BAND_2", "SATURATION_BAND_3", "SATURATION_BAND_4",
    ):
        match = re.search(rf"(?m)^\s*{key}\s*=\s*([^\r\n]+)", text)
        if match:
            fields[key] = match.group(1).strip().strip('"')
    return fields


def stretch(band: np.ndarray, low: float = 2.0, high: float = 98.0) -> np.ndarray:
    valid = band[band > 0]
    if valid.size == 0:
        return np.zeros(band.shape, dtype=np.uint8)
    lo, hi = np.percentile(valid, [low, high])
    if hi <= lo:
        hi = lo + 1.0
    return np.clip((band - lo) / (hi - lo) * 255.0, 0, 255).astype(np.uint8)


def write_multiband(path: Path, bands: list[np.ndarray], origin: tuple[float, float], pixel: float) -> str:
    """Write one georeferenced image with four spectral samples per pixel."""
    import tifffile
    scale = (float(pixel), float(pixel), 0.0)
    tiepoint = (0.0, 0.0, 0.0, float(origin[0]), float(origin[1]), 0.0)
    geokeys = (
        1, 1, 0, 3,
        1024, 0, 1, 1,   # GTModelTypeGeoKey = projected
        1025, 0, 1, 1,   # GTRasterTypeGeoKey = PixelIsArea
        3072, 0, 1, 32610,  # ProjectedCSTypeGeoKey = WGS84 / UTM 10N
    )
    tifffile.imwrite(path, np.stack(bands, axis=-1).astype(np.uint16),
                     photometric="minisblack", planarconfig="contig",
                     extrasamples=["unspecified"] * 3, compression="deflate", metadata=None,
                     extratags=[(33550, "d", 3, scale, False), (33922, "d", 6, tiepoint, False),
                                (34735, "H", len(geokeys), geokeys, False), (42113, "s", 0, "0", False)])
    return "单页四波段 GeoTIFF，UTM 10N"


def command_build(args: argparse.Namespace) -> int:
    scene = args.scene
    scene_dir = Path(args.raw) / scene
    if not scene_dir.exists():
        print(f"找不到原始目录：{scene_dir}；请先运行 fetch。", file=sys.stderr)
        return 1

    mtl = read_mtl(scene_dir, scene)
    ul_x = float(mtl["CORNER_UL_PROJECTION_X_PRODUCT"])
    ul_y = float(mtl["CORNER_UL_PROJECTION_Y_PRODUCT"])
    pixel = float(mtl.get("GRID_CELL_SIZE_REFLECTIVE", "30"))
    lines = int(mtl["REFLECTIVE_LINES"])
    samples = int(mtl["REFLECTIVE_SAMPLES"])

    centre_lat, centre_lon = args.centre_lat, args.centre_lon
    cx, cy = latlon_to_utm(centre_lat, centre_lon)
    half = args.size_km * 1000.0 / 2.0
    left = max(0, int(round((cx - half - ul_x) / pixel)))
    upper = max(0, int(round((ul_y - (cy + half)) / pixel)))
    right = min(samples, int(round((cx + half - ul_x) / pixel)))
    lower = min(lines, int(round((ul_y - (cy - half)) / pixel)))
    window = (left, upper, right, lower)

    bands: dict[str, np.ndarray] = {}
    for band in ("1", "2", "3", "4"):
        path = scene_dir / f"{scene}_B{band}.TIF"
        with Image.open(path) as image:
            bands[band] = np.array(image.crop(window), dtype=np.float32)

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    stack = [bands[b] for b in ("1", "2", "3", "4")]
    multi = out_dir / "davis-multiband-2004.tif"
    note = write_multiband(
        multi, stack,
        origin=(ul_x + left * pixel, ul_y - upper * pixel),
        pixel=pixel,
    )

    if not args.no_previews:
        for label, order, name in (
            ("真彩色 3/2/1", ("3", "2", "1"), "landsat7-davis-true-colour-2004.png"),
            ("标准假彩色 4/3/2", ("4", "3", "2"), "landsat7-davis-false-colour-2004.png"),
        ):
            rgb = np.dstack([stretch(bands[b]) for b in order])
            valid = np.ones(rgb.shape[:2], dtype=bool)
            for b in order:
                valid &= bands[b] > 0
            rgb[~valid] = (24, 24, 24)
            Image.fromarray(rgb, mode="RGB").save(out_dir / name)
            print(f"  写出 {label} -> {name}")

    source = {
        "id": f"landsat7-{mtl.get('WRS_PATH', '')}{mtl.get('WRS_ROW', '')}-{mtl.get('DATE_ACQUIRED', '').replace('-', '')}",
        "platform": "Landsat 7",
        "sensor": "ETM+",
        "sceneId": scene,
        "wrsPath": int(mtl.get("WRS_PATH", 0)),
        "wrsRow": int(mtl.get("WRS_ROW", 0)),
        "acquired": f"{mtl.get('DATE_ACQUIRED', '')}T{mtl.get('SCENE_CENTER_TIME', '')}",
        "cloudCoverPercent": float(mtl.get("CLOUD_COVER", "nan")),
        "sunElevationDegrees": float(mtl.get("SUN_ELEVATION", "nan")),
        "collection": (
            f"Collection {int(mtl.get('COLLECTION_NUMBER', '1'))}, "
            f"Tier {str(mtl.get('COLLECTION_CATEGORY', 'T1')).lstrip('T')}, "
            f"{mtl.get('DATA_TYPE', '?')}"
        ),
        "projection": f"UTM zone {UTM_ZONE}N, WGS84, {pixel:.0f} m",
        "source": f"{BUCKET}/{scene_prefix(scene)}",
        "sourcePage": "https://registry.opendata.aws/usgs-landsat/",
        "license": "USGS Landsat open data: no restrictions on use or redistribution; cite the USGS as the source.",
        "licenseUrl": "https://www.usgs.gov/faqs/are-there-any-restrictions-use-or-redistribution-landsat-data",
        "multibandFile": multi.name,
        "multibandBandOrder": ["1=blue", "2=green", "3=red", "4=near infrared"],
        "multibandNote": note,
        "bandsUsed": {"trueColour": "R=B3, G=B2, B=B1", "falseColour": "R=B4, G=B3, B=B2"},
        "crop": {
            "centreLatLon": [centre_lat, centre_lon],
            "sizeKm": args.size_km,
            "pixels": [window[2] - window[0], window[3] - window[1]],
            "windowInScene": list(window),
        },
        "processing": "Per-band 2nd-98th percentile linear stretch on the crop, then assigned to R/G/B channels. Zero-valued (no-data) pixels drawn as flat dark grey. No colour adjustment, no sharpening, no gap filling.",
        "knownLimitations": [
            "Acquired after the 31 May 2003 scan line corrector failure, so diagonal data gaps are visible.",
            "Bands 1-5 and 7 are flagged SATURATION_BAND = Y in the metadata, so some bright surfaces are clipped.",
            "Tier 2, L1GT: systematic correction only, no terrain correction; not suitable for precise measurement.",
            "Teaching crop only: a small window, not the full scene.",
        ],
    }
    (out_dir / "source.json").write_text(json.dumps(source, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"\n输出目录：{out_dir}")
    print(f"多波段文件：{multi.name}（{note}）")
    print(f"裁剪窗口：{window}，{window[2] - window[0]}×{window[3] - window[1]} 像素")
    return 0


# --------------------------------------------------------------------------- #

def main() -> int:
    parser = argparse.ArgumentParser(description="AGISTutor Landsat 教学数据工具")
    sub = parser.add_subparsers(dest="command", required=True)

    fetch = sub.add_parser("fetch", help="从公开桶下载并校验波段")
    fetch.add_argument("--scene", default=DEFAULT_SCENE)
    fetch.add_argument("--bands", default="B1,B2,B3,B4,BQA")
    fetch.add_argument("--out", required=True, help="原始数据目录（建议放在仓库外）")
    fetch.set_defaults(func=command_fetch)

    build = sub.add_parser("build", help="生成多波段 GeoTIFF 与两幅预览图")
    build.add_argument("--scene", default=DEFAULT_SCENE)
    build.add_argument("--raw", required=True, help="fetch 下载到的上级目录")
    build.add_argument("--out", default="public/data/landsat")
    build.add_argument("--centre-lat", type=float, default=DEFAULT_CENTRE[0])
    build.add_argument("--centre-lon", type=float, default=DEFAULT_CENTRE[1])
    build.add_argument("--size-km", type=float, default=DEFAULT_SIZE_KM)
    build.add_argument("--no-previews", action="store_true", help="只生成多波段文件")
    build.set_defaults(func=command_build)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
