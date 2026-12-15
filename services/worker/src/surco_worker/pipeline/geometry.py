from pyproj import Transformer
from shapely import Polygon, transform


def utm_epsg(field: Polygon) -> int:
    centre = field.centroid
    return (32600 if centre.y >= 0 else 32700) + min(60, int((centre.x + 180) // 6) + 1)


def project(field: Polygon, epsg: int, buffer_m: float = 15) -> Polygon:
    transformer = Transformer.from_crs(4326, epsg, always_xy=True)
    interior = transform(field, transformer.transform, interleaved=False).buffer(
        -buffer_m
    )
    if interior.is_empty:
        raise ValueError("Buffer removes the whole field")
    return interior
