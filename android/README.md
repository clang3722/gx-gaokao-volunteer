# 安卓 APP

作者：clang（LanMay Studio · 岚芒工作室）

这是网站的安卓壳：一个 WebView 包，加载你电脑上跑的网站。

## 怎么用

1. 装 APK
2. 第一次打开会让你填服务器地址，比如 `192.168.1.5:8787`
3. 手机和电脑要在同一个局域网
4. 想换地址：按手机菜单键（或重新打开后在设置里改）

## 怎么编译

本地编译需要 Android SDK + JDK 17，比较麻烦。推荐用 GitHub Actions 自动构建：

- 推代码到仓库后，Actions 里的 `build-apk` 会自动跑
- 跑完在 Actions 的 artifact 里下载 `gaokao-apk`
- 也可以手动触发：Actions → build-apk → Run workflow

APK 用的是 debug 签名，直接装就行，不能上应用商店。

## 如果想改成正式 App

现在这个是「壳」方案，网站更新不用重新发 APK。
如果要做成独立 App（数据打进包里、不用连服务器），得把 SQLite 和 FastAPI 搬进手机端，那是另一个工程量，要重写后端。
