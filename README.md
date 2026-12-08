# 广西高考志愿填报模拟平台

一个只服务广西考生的志愿填报模拟工具：录入分数自动换算位次，按「险 / 冲 / 稳 / 保 / 垫 / 兜」六档筛院校专业，看三年录取数据，生成志愿表。

作者：clang（LanMay Studio · 岚芒工作室）

## 下载

- 安卓版 APK：[Releases](https://github.com/clang3722/gx-gaokao-volunteer/releases/latest)（自带数据库，装上即用，不用连服务器）

## 功能

- **智能选校**：输入分数自动换算全区位次，按院校优先 / 专业优先 / 职业优先三种方式筛选
- **冲稳保六档**：按「专业参考位次 ÷ 考生位次」分档，带录取概率估算
- **三年数据**：2023-2025 专业级录取分与位次，2026 专业组投档线
- **一分一段**：2022-2026 历年分数段查询
- **院校 / 专业查询**：院校详情、专业详情、开设院校、三年走势
- **志愿表**：一键生成、增删排序、多套方案、导出 CSV、风险检测
- **院校对比**：最多 4 所并排对比
- **排除中外合作**：避免被高学费合作项目的低分误导
- 亮色 / 暗色主题，手机电脑自适应

## 技术栈

- 后端：Python + FastAPI + SQLite（零重型依赖，不用 pandas）
- 前端：原生 HTML / CSS / JavaScript，纯静态
- 数据：SQLite 单文件

## 本地运行

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt

# 需要自己准备 gaokao.db（见下方数据说明）
GAOKAO_DB=/path/to/gaokao.db uvicorn app:app --host 0.0.0.0 --port 8787
```

打开 http://127.0.0.1:8787

也可以用 `./start.sh`，它默认找 `../gaokao_data/gaokao.db`。

## 环境变量

| 变量 | 说明 |
|---|---|
| `GAOKAO_DB` | SQLite 数据库路径，默认 `../gaokao_data/gaokao.db` |
| `GAOKAO_PUBLIC` | 前端静态目录，默认 `./public` |
| `GAOKAO_TOKEN` | 访问口令，设了之后 `/api` 需要 `X-Access-Token` 头 |

## 部署到服务器

1. 把本目录和数据库一起拷上去
2. 反代示例（nginx）：

```nginx
location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
}
```

3. systemd 示例：

```ini
[Service]
WorkingDirectory=/opt/gaokao-web
Environment=GAOKAO_DB=/opt/gaokao_data/gaokao.db
Environment=GAOKAO_TOKEN=换成你的口令
ExecStart=/opt/gaokao-web/.venv/bin/uvicorn app:app --host 127.0.0.1 --port 8787
Restart=always
```

4. 上公网记得开 `GAOKAO_TOKEN`，别裸奔

## 数据

仓库根目录带了 `gaokao.db.gz`（约 34MB，解压后 240MB），解压就能用：

```bash
gunzip -k gaokao.db.gz
GAOKAO_DB=./gaokao.db uvicorn app:app --port 8787
```

安卓版把这个库直接打进了安装包，不依赖服务器。

需要用到的表：

| 表 | 内容 |
|---|---|
| `algo_master` | 专业级主表（院校、专业组、专业、选科、计划、三年录取分位次、院校画像） |
| `colleges` | 院校画像 |
| `majors` | 专业画像 |
| `clean_rank` | 2022-2025 一分一段 |
| `rank_2026` | 2026 一分一段 |
| `admit_2026_group` | 2026 专业组投档线 |
| `plan_2026` | 2026 招生计划 |

数据来源：

- 一分一段、投档线：广西招生考试院（`www.gxeea.cn`）公开数据
- 招生计划、专业录取分：公开资料整理

**注意**：

- 数据由公开渠道整理，不保证完整准确
- 2022、2023 是老高考（文科 / 理科），2024 起才是新高考（物理 / 历史 + 院校专业组）
- 2026 官方只公布到院校专业组，没有专业级分数
- 压线专业组里很多是中外合作办学，学费 2-3 万，别当成普通公办
- 正式填报请以广西招生考试院官方公布为准

## 许可

MIT License，随便用，保留署名就行。详见 [LICENSE](LICENSE)。

---

LanMay Studio · 岚芒工作室 · clang
