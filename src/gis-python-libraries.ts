// GIS 相关 Python 库简介（GIS 程序设计基础）
// browser 字段依据：在 Pyodide 314.0.8（本 notebook 使用的浏览器 Python）中实际加载并运行示例的结果。

export type BrowserSupport =
  | { kind: 'pyodide'; packages: string[] }      // Pyodide 官方提供，可在浏览器 notebook 中加载
  | { kind: 'micropip'; packages: string[] }     // 纯 Python 包，可用 micropip 安装
  | { kind: 'no'; reason: string };              // 浏览器中不能运行

export type GisLibrary = {
  id: string;
  name: string;
  zh: string;
  group: '基础工具' | '矢量数据' | '栅格数据' | '坐标与投影' | '地图与可视化' | '空间分析';
  problem: string;
  example: string;
  browser: BrowserSupport;
  tryCode?: string;
};

export const GIS_LIBRARIES: GisLibrary[] = [
  {
    id: 'numpy', name: 'NumPy', zh: '数值计算基础库', group: '基础工具',
    problem: '用“数组”一次处理大量数字，例如一整幅遥感影像的像元值。很多 GIS 库都建立在它之上。',
    example: 'import numpy as np\nband = np.array([[12, 15], [20, 18]])\nprint(band.mean())   # 4 个像元的平均值',
    browser: { kind: 'pyodide', packages: ['numpy'] },
    tryCode: 'import numpy as np\nband = np.array([[12, 15], [20, 18]])\nprint("平均像元值:", band.mean())',
  },
  {
    id: 'pandas', name: 'Pandas', zh: '表格数据处理库', group: '基础工具',
    problem: '像操作 Excel 一样读写、筛选、统计表格，例如监测站属性表、CSV 坐标文件。',
    example: 'import pandas as pd\ndf = pd.DataFrame({"站名": ["南湖桥涵洞"], "积水cm": [68]})\nprint(df[df["积水cm"] >= 30])',
    browser: { kind: 'pyodide', packages: ['pandas'] },
    tryCode: 'import pandas as pd\ndf = pd.DataFrame({"站名": ["北门低洼口", "南湖桥涵洞", "图书馆广场"], "积水cm": [42, 68, 8]})\nprint(df[df["积水cm"] >= 30])',
  },
  {
    id: 'matplotlib', name: 'Matplotlib', zh: '绘图库', group: '地图与可视化',
    problem: '画折线图、散点图、柱状图，也可以把空间数据画成简单的静态地图。',
    example: 'import matplotlib.pyplot as plt\nplt.bar(["S01", "S02"], [42, 68])\nplt.show()',
    browser: { kind: 'pyodide', packages: ['matplotlib'] },
    tryCode: 'import matplotlib\nmatplotlib.use("Agg")\nimport matplotlib.pyplot as plt\nfig, ax = plt.subplots()\nax.bar(["S01", "S02", "S03"], [42, 68, 8])\nprint("Matplotlib", matplotlib.__version__, "已画出柱状图，柱子数量:", len(ax.patches))',
  },
  {
    id: 'shapely', name: 'Shapely', zh: '几何对象库', group: '矢量数据',
    problem: '创建点、线、面，并判断它们的空间关系（相交、包含、距离），或做缓冲区。',
    example: 'from shapely.geometry import Point\nlake = Point(0, 0).buffer(1)   # 以原点为圆心、半径 1 的圆面\nprint(Point(0.5, 0).within(lake))',
    browser: { kind: 'pyodide', packages: ['shapely'] },
    tryCode: 'import shapely\nfrom shapely.geometry import Point\nlake = Point(0, 0).buffer(1)\nprint("Shapely", shapely.__version__)\nprint("点 (0.5, 0) 在圆内:", Point(0.5, 0).within(lake))\nprint("圆的面积:", round(lake.area, 3))',
  },
  {
    id: 'geopandas', name: 'GeoPandas', zh: '地理表格库', group: '矢量数据',
    problem: '在 Pandas 表格上加一列 geometry（几何形状），就能读写 Shapefile、GeoJSON，做空间连接、叠加、缓冲区，并直接画地图。',
    example: 'import geopandas as gpd\nst = gpd.read_file("stations.geojson")\nprint(st.head())\nst.plot()',
    browser: { kind: 'pyodide', packages: ['geopandas'] },
    tryCode: 'import geopandas as gpd\nfrom shapely.geometry import Point\ng = gpd.GeoDataFrame(\n    {"站名": ["南湖桥涵洞", "图书馆广场"], "积水cm": [68, 8]},\n    geometry=[Point(116.35, 39.99), Point(116.36, 40.00)],\n    crs="EPSG:4326",\n)\nprint("GeoPandas", gpd.__version__)\nprint(g)\nm = g.to_crs("EPSG:32650")   # 转成以米为单位的投影坐标\nprint("投影后坐标:", [(round(p.x, 1), round(p.y, 1)) for p in m.geometry])',
  },
  {
    id: 'fiona', name: 'Fiona', zh: '矢量文件读写库', group: '矢量数据',
    problem: '逐条读取或写出 Shapefile、GeoJSON 等矢量文件，GeoPandas 读取文件时底层也会用到它。',
    example: 'import fiona\nwith fiona.open("roads.shp") as src:\n    for feat in src:\n        print(feat["properties"])',
    browser: { kind: 'pyodide', packages: ['fiona'] },
    tryCode: 'import fiona\nprint("Fiona", fiona.__version__)\nprint("支持的部分格式:", [k for k in fiona.supported_drivers if k in ("GeoJSON", "ESRI Shapefile", "GPKG")])',
  },
  {
    id: 'pyproj', name: 'PyProj', zh: '坐标转换库', group: '坐标与投影',
    problem: '在不同坐标系之间转换坐标，例如把经纬度（EPSG:4326）转换成以米为单位的投影坐标，方便计算距离和面积。',
    example: 'from pyproj import Transformer\nt = Transformer.from_crs(4326, 32650, always_xy=True)\nprint(t.transform(116.35, 39.99))',
    browser: { kind: 'pyodide', packages: ['pyproj'] },
    tryCode: 'from pyproj import Transformer\nt = Transformer.from_crs(4326, 32650, always_xy=True)\nx, y = t.transform(116.35, 39.99)\nprint("经纬度 (116.35, 39.99) → UTM 50N:", round(x, 1), round(y, 1), "米")',
  },
  {
    id: 'rasterio', name: 'Rasterio', zh: '栅格数据读写库', group: '栅格数据',
    problem: '读取 GeoTIFF 等栅格（遥感影像、DEM），拿到像元数组、分辨率和坐标系，也可以写出结果。',
    example: 'import rasterio\nwith rasterio.open("dem.tif") as src:\n    dem = src.read(1)\n    print(src.crs, dem.shape)',
    browser: { kind: 'pyodide', packages: ['rasterio', 'numpy'] },
    tryCode: 'import numpy as np, rasterio\nfrom rasterio.io import MemoryFile\nfrom rasterio.transform import from_origin\ndem = np.array([[12.4, 11.2, 16.8], [14.1, 11.8, 15.0]], dtype="float32")\nwith MemoryFile() as mem:\n    with mem.open(driver="GTiff", height=2, width=3, count=1, dtype="float32",\n                  crs="EPSG:4326", transform=from_origin(116.3, 40.0, 0.01, 0.01)) as dst:\n        dst.write(dem, 1)\n    with mem.open() as src:\n        print("Rasterio", rasterio.__version__, "坐标系:", src.crs)\n        print(src.read(1))',
  },
  {
    id: 'gdal', name: 'GDAL', zh: '地理数据转换底层库', group: '栅格数据',
    problem: '能读写几乎所有栅格和矢量格式，并做格式转换、重投影、裁剪。Rasterio、Fiona 等都建立在它之上。命令行工具（如 gdalwarp）也很常用。',
    example: 'from osgeo import gdal\nds = gdal.Open("dem.tif")\nprint(ds.RasterXSize, ds.RasterYSize)',
    browser: { kind: 'no', reason: 'Pyodide 里带有 GDAL 的底层程序库（供 Rasterio 使用），但没有提供 Python 的 osgeo 接口，所以这段代码不能在浏览器里运行。' },
  },
  {
    id: 'xarray', name: 'Xarray', zh: '多维标注数组库', group: '栅格数据',
    problem: '处理带有维度名称和坐标的多维数据，例如“时间 × 纬度 × 经度”的气象、降水数据（NetCDF）。',
    example: 'import xarray as xr\nds = xr.open_dataset("rain.nc")\nprint(ds["precip"].mean(dim="time"))',
    browser: { kind: 'pyodide', packages: ['xarray'] },
    tryCode: 'import numpy as np, xarray as xr\nrain = xr.DataArray(np.arange(12).reshape(3, 4), dims=["lat", "lon"])\nprint("Xarray", xr.__version__)\nprint(rain)\nprint("平均值:", float(rain.mean()))',
  },
  {
    id: 'rioxarray', name: 'rioxarray', zh: '带地理参考的 Xarray 扩展', group: '栅格数据',
    problem: '让 Xarray 读写栅格时保留坐标系、分辨率等地理信息，方便裁剪和重投影。',
    example: 'import rioxarray\ndem = rioxarray.open_rasterio("dem.tif")\nprint(dem.rio.crs)',
    browser: { kind: 'no', reason: '实测用 micropip 安装失败：它依赖的 rasterio 版本在 Pyodide 314 中找不到可用的安装包。' },
  },
  {
    id: 'folium', name: 'Folium', zh: '交互式网页地图库', group: '地图与可视化',
    problem: '用几行代码生成可以缩放、点击的网页地图（基于 Leaflet），适合展示采样点和区域。',
    example: 'import folium\nm = folium.Map(location=[39.99, 116.35], zoom_start=12)\nfolium.Marker([39.99, 116.35], tooltip="南湖桥涵洞").add_to(m)\nm.save("map.html")',
    browser: { kind: 'micropip', packages: ['folium'] },
    tryCode: 'import folium\nm = folium.Map(location=[39.99, 116.35], zoom_start=12)\nfolium.Marker([39.99, 116.35], tooltip="南湖桥涵洞").add_to(m)\nprint("Folium", folium.__version__, "已生成地图网页，HTML 长度:", len(m._repr_html_()))',
  },
  {
    id: 'leafmap', name: 'Leafmap', zh: '交互式地理可视化库', group: '地图与可视化',
    problem: '在 Jupyter 里快速显示和叠加多种地理数据，适合交互式探索。',
    example: 'import leafmap\nm = leafmap.Map(center=[39.99, 116.35], zoom=12)\nm',
    browser: { kind: 'no', reason: '实测用 micropip 安装失败：它依赖的 duckdb 在 Pyodide 314 中没有可用的安装包。' },
  },
  {
    id: 'whitebox', name: 'WhiteboxTools', zh: '地形与水文分析工具', group: '空间分析',
    problem: '提供大量地形和水文分析工具，例如填洼、汇流累积、河网提取。Python 包 whitebox 负责调用它。',
    example: 'import whitebox\nwbt = whitebox.WhiteboxTools()\nwbt.fill_depressions("dem.tif", "dem_filled.tif")',
    browser: { kind: 'no', reason: 'Python 包可以装上，但它要下载本机运行的 WhiteboxTools 程序；实测在浏览器里创建 WhiteboxTools() 时直接退出，无法使用。' },
  },
  {
    id: 'pysal', name: 'PySAL', zh: '空间统计分析库', group: '空间分析',
    problem: '做空间统计：空间权重、空间自相关（如 Moran\'s I）、热点分析、区域划分等。常用其中的 libpysal 等子库。',
    example: 'import libpysal\nw = libpysal.weights.lat2W(3, 3)   # 3×3 格网的邻接关系\nprint(w.n, w.mean_neighbors)',
    browser: { kind: 'micropip', packages: ['libpysal'] },
    tryCode: 'import libpysal\nw = libpysal.weights.lat2W(3, 3)\nprint("libpysal", libpysal.__version__, "区域数:", w.n, "平均邻居数:", w.mean_neighbors)',
  },
  {
    id: 'arcpy', name: 'ArcPy', zh: 'ArcGIS 官方 Python 包', group: '空间分析',
    problem: '在 ArcGIS Pro 中用 Python 调用地理处理工具、批量处理数据和地图，需要安装 ArcGIS Pro 并有许可。',
    example: 'import arcpy\narcpy.analysis.Buffer("roads", "roads_buf", "100 Meters")',
    browser: { kind: 'no', reason: 'ArcPy 是 Esri 的商业软件组件，只能随 ArcGIS Pro 在本机安装使用，浏览器里没有。' },
  },
];
