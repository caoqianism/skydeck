# SkyDeck · 窗边的复古航班雷达

[在线体验](https://caoqianism.github.io/skydeck/) · [完整图库](https://caoqianism.github.io/skydeck/docs/gallery.html) · [下载发行版](https://github.com/caoqianism/skydeck/releases/latest)

这套界面源自义乌的一扇窗。把旧平板放在窗台上，看看飞过头顶的飞机，翻一翻自己收集的机型。

![雷达主界面](radar.webp)

## 第一次打开

点 **Yiwu demo** 直接体验义乌演示。也可以选城市预设、手动输入经纬度，或点 **Use my location** 授权定位。检查时区、海拔和站点代号，在罗盘上点选窗户面向的方向。正北为 0°，正东为 90°。下方滑杆控制视野宽度。点 **Save & start** 保存。

点左上角机翼徽标，再点 **Station setup** 可重新设置。手机上向下滚动可见罗盘。定位通常需要 HTTPS 或本机回环地址，手动填写不需要定位权限。

**在线演示使用模拟数据。** 切换到其他城市可以改变雷达中心、时间和视野方向。真实航班需要你自己的接收器或数据服务。模拟地形和窗户提醒仅供观赏，不能用于导航、避障或任何飞行安全决策。

## 自己搭建

解压后可以直接打开 `index.html`。若浏览器限制本地文件保存配置，建议在项目目录用 Python 3.10 或更高版本启动。

```sh
python3 server.py
```

访问 [本机预览](http://127.0.0.1:8080/)。已有 readsb 接收器的用户，可以指定实时更新的文件路径，或提供本机能访问的 HTTP 地址。

```sh
READSB_SOURCE=/run/readsb/aircraft.json python3 server.py
```

也可以用 Docker Compose。将下方示例地址替换为容器可访问的接收器地址。省略 `READSB_SOURCE` 就以演示模式启动。

```sh
READSB_SOURCE=http://receiver.local/tar1090/data/aircraft.json docker compose up --build -d
```

在设置里选择 **ADS-B receiver**，把观测点选在接收器附近。LIVE 表示数据源正常，90 公里内没有飞机时也可能显示 LIVE。接收器断开或快照过期会显示 OFFLINE。缺少起降机场信息时，两块翻页牌显示方位和航迹方向。接收器版战报统计本次浏览会话。

默认只允许本机访问。要在同一可信局域网的平板上使用，Python 版通过 `SKYDECK_HOST`，Compose 版通过 `BIND_ADDRESS`，指定电脑的局域网地址，再用平板打开该地址的 8080 端口。服务没有账号认证，请勿暴露到公网。

## 功能和边界

- 点雷达上的飞机查看详情，点列表锁定目标。BOARD 为航班板，CARDS 为机型图鉴。时钟可切全屏，设置里可开启夜间和待机。
- TOWER 尝试调用浏览器的本地英语语音。是否可用取决于设备和浏览器。实拍照片、实时天气、空间站预报、无线电及无人机接收需要额外的[配套服务](live.md)。
- 演示版和接收器版在浏览器内计算距离，站点设置和图鉴保存在当前浏览器。清除站点数据可重置。自定义服务模式会向服务器发送观测点坐标。
- 项目采用 [MIT 许可](../LICENSE)，字体和地图资料见[资源说明](../NOTICE.md)。
