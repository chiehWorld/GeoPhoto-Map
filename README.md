# GeoPhoto Map 🌍📸

GeoPhoto Map 是一款专为摄影爱好者和 NAS 用户设计的个人照片地图展示系统。它能自动扫描您的照片库，提取 GPS 元数据，并在交互式地图上以聚合簇的形式展示您的足迹。

![GeoPhoto 桌面预览](docs/desktop.png)

## 地图与相册

- 用 Map 浏览聚合标记，用 Gallery 按日期查看所有带 GPS 的照片。可按文件名和日期搜索，点击照片查看大图，方向键翻页，Esc 退出。点击 Show on map 定位。
- 数据库为空时显示 Demo library。示例照片来自 Unsplash，日期和地点均为虚构，来源见 [credits.txt](public/demo/credits.txt)。扫描到真实照片后自动退出演示。
- 点击右上角设置，输入服务器上的照片目录并点击 Save and scan。每五分钟自动扫描新增文件。移除目录只会停止后续扫描，保留已有索引。
- 照片留在本机。浏览器会向地图服务请求当前视野的瓦片。服务未设置登录认证，建议限于可信网络使用。

## 本地运行

使用 Node.js 22，执行 `npm ci` 和 `npm run dev`，打开 http://localhost:3000 。默认扫描项目中的 photos 目录。内置 exifr 读取 GPS，安装 ExifTool 后可以补充识别更多格式。已有 SQLite 索引沿用原结构。

## 🚀 快速开始 (Docker)

### 1. 准备工作
确保您的宿主机上已安装 Docker。

### 2. 构建镜像
```bash
docker build -t geophoto-map .
```

### 3. 运行容器
```bash
docker run -d --name geophoto -p 3000:3000 \
  -v "/你的照片路径:/app/photos_external" \
  -v "/你的缩略图存储路径:/app/thumbnails" \
  -v "/你的数据库存储路径:/app/data" \
  geophoto-map
```

## 📂 目录说明

在 Docker 的 volumes 配置中，冒号（:）后面的部分是容器内部的路径。你可以根据自己的喜好自由命名，但为了方便管理和在应用界面中识别，建议遵循以下几个原则：

1. 推荐的命名方式：建议统一使用 /app/ 作为前缀，后面接一个描述性的名称。
例如：
```
  - "/volume1/photo:/app/photos_main"           # 主照片库
  - "/volume2/backup/iphone:/app/photos_iphone" # 手机备份
  - "/volume3/archive/2023:/app/photos_2023"    # 年度归档
```

2. 命名建议:
- 使用下划线或连字符：避免使用空格（例如用 photos_main 而不是 photos main）。
- 具有辨识度：因为这些名字（如 /app/photos_main）会直接显示在你网页端的“Photo folders”列表中，起一个你能一眼看出是哪个文件夹的名字会很有帮助。
- 不要冲突：确保容器内路径是唯一的，不要把两个不同的物理文件夹映射到同一个容器路径。

3. 如何在应用中使用:
- 当你按照 YAML 挂载好并启动容器后：
  - 打开 GeoPhoto Map 网页。
  - 点击右上角的设置按钮。
  - 在输入框中输入你在 YAML 中定义的容器内路径（例如 /app/photos_main）。
  - 点击 "+" 号添加。
  - 对其他路径（如 /app/photos_iphone）重复上述步骤，最后点击 Save and scan。

## 💡 迁移至群晖 (Synology)

1. 在本地使用 `docker save geophoto-map > geophoto-map.tar` 导出镜像。
2. 在群晖 **Container Manager** 中导入该 `.tar` 文件。
3. 使用 **Docker Compose** (项目) 进行部署，确保卷映射（Volumes）指向正确的共享文件夹路径。

---
*GeoPhoto Map - 让每一张照片都有迹可循。*
