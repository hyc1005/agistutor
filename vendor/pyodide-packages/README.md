# 浏览器 Python 库安装包（Pyodide 314.0.8）

GIS 库简介里「试一试：在浏览器里运行」用到的库文件放在这里，浏览器从本站同源加载，
不需要访问 jsDelivr CDN 或 PyPI，因此在无法访问外网或系统代理不可用时也能运行。

- 本目录下的 `*.whl`：Pyodide 314.0.8 官方包（numpy、pandas、matplotlib、shapely、geopandas、fiona、pyproj、rasterio、xarray、micropip，以及 folium、libpysal 依赖的 scipy、scikit-learn、requests 等），共 41 个。
- `pypi/`：PyPI 上的纯 Python 包 branca 0.8.2、folium 1.0.0、libpysal 4.15.1。
- `packages.json`：清单，记录文件列表、folium / libpysal 需要先加载的依赖，以及每个文件的 sha256。

`npm run dev` / `npm run build` 之前会自动运行 `scripts/copy-pyodide.mjs`，把这些文件复制到 `public/pyodide/`
（`public/pyodide/` 已被 gitignore，属于生成目录）。如果这里缺少某个文件，脚本会尝试从 node_modules/pyodide 或
CDN / PyPI 下载并缓存到这里；下载失败只提示，不影响 notebook 本身。

体积约 69 MB。是否把这些文件提交进 git 由维护者决定：
- 提交：任何环境构建出的站点都自带库文件，部署后离线可用。
- 不提交：构建时需要能访问 CDN / PyPI 才能下载；下载不到时，站点会退回在浏览器里从 CDN 下载。
