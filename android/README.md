# 安卓 APP

作者：clang（LanMay Studio · 岚芒工作室）

这是**自带数据库**的版本：整个网站打进手机，不用连电脑。

## 原理

- `assets/gaokao.db.gz` 是压缩后的 SQLite 数据库，随安装包一起打进 APK
- 第一次打开时解压到 App 私有目录
- App 内置一个本地 API 服务（`127.0.0.1:8787`），用 Android 原生 SQLite 实现了网页版的查询接口
- 前端从 assets 加载，打开就是完整功能，断网也能用

## 安装

直接装 APK，打开就能用，不用填服务器地址。

## 本地编译

需要 JDK 17 和 Android SDK 34。

```bash
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=/path/to/android-sdk
cd android
echo "sdk.dir=$ANDROID_HOME" > local.properties
gradle assembleRelease
```

产物在 `android/app/build/outputs/apk/release/app-release.apk`。

APK 用的是 debug 签名，能直接装，不能上应用商店。

## 对比网页版

| | 网页版 | 安卓版 |
|---|---|---|
| 数据 | 服务器上的 SQLite | 打进 APK |
| 后端 | Python FastAPI | Android 原生 SQLite + NanoHTTPD |
| 要不要联网 | 要连服务器 | 不用 |
| 更新数据 | 换服务器上的库 | 重新打包 APK |

两个版本的接口和前端是同一套，改前端时两边共用。
