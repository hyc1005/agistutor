import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def feature(identifier, kind, geometry, coordinates, name):
    return {
        "type": "Feature", "id": identifier,
        "properties": {"kind": kind, "name": name},
        "geometry": {"type": geometry, "coordinates": coordinates},
    }


source = Path(sys.argv[1])
osm = ET.parse(source).getroot()
nodes = {node.get("id"): [float(node.get("lon")), float(node.get("lat"))]
         for node in osm.findall("node")}
walkable = {"footway", "path", "pedestrian", "steps", "cycleway"}
features = []
for way in osm.findall("way"):
    tags = {tag.get("k"): tag.get("v") for tag in way.findall("tag")}
    refs = [nd.get("ref") for nd in way.findall("nd")]
    if not all(ref in nodes for ref in refs):
        continue
    coordinates = [nodes[ref] for ref in refs]
    identifier = f"way/{way.get('id')}"
    if "building" in tags and len(coordinates) >= 4 and coordinates[0] == coordinates[-1]:
        features.append(feature(identifier, "building", "Polygon", [coordinates], tags.get("name", "校园建筑")))
    elif tags.get("highway") in walkable and tags.get("foot") != "no" and tags.get("access") not in {"private", "no"} and len(coordinates) >= 2:
        features.append(feature(identifier, "path", "LineString", coordinates, tags.get("name", "校园步道")))

output = Path(__file__).resolve().parents[1] / "public/data/uc-davis.geojson"
output.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
for kind in ("building", "path"):
    print(kind, sum(item["properties"]["kind"] == kind for item in features))
